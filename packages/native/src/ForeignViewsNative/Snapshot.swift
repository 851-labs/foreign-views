#if DEBUG
import AppKit
import PDFKit
import ScreenCaptureKit
import WebKit

// While a window is moving or opening the compositor may supply a thumbnail
// in one corner of a transparent frame. Foreign Views windows have opaque interiors.
// Check the middle of each edge just inside the rounded corners.
func coversWindow(_ bitmap: NSBitmapImageRep) -> Bool {
    let x = bitmap.pixelsWide, y = bitmap.pixelsHigh
    guard x > 0, y > 0 else { return false }
    return [(x / 16, y / 2), (x * 15 / 16, y / 2), (x / 2, y / 16), (x / 2, y * 15 / 16)]
        .allSatisfy { (bitmap.colorAt(x: $0.0, y: $0.1)?.alphaComponent ?? 0) > 0 }
}

/// Draw this host's window, including any native toolbar outside its content
/// view. Never ask the window server for a capture or order the window in.
@MainActor
func offscreenBitmap(_ window: NSWindow) async throws -> NSBitmapImageRep {
    guard !window.isVisible, !window.isKeyWindow, !NSApp.isActive,
          let view = window.contentView else { throw WireError.invalid("expected a hidden window") }
    window.layoutIfNeeded()
    var capture = view
    if window.toolbar?.items.isEmpty == false, let frame = view.superview { capture = frame }
    capture.layoutSubtreeIfNeeded()
    // GPU, web, source list and tiled PDF content can live outside the view's normal drawing pass.
    // Temporarily put their pixels in place in the actual hierarchy, so
    // clipping, scroll offsets and SwiftUI overlays retain their order.
    func surfaces(_ v: NSView) -> [NSView] {
        if v.isHiddenOrHasHiddenAncestor || v.visibleRect.isEmpty { return [] }
        if v is Canvas || v is WKWebView || v is PDFView { return [v] }
        if let outline = v as? NSOutlineView, outline.style == .sourceList { return [outline] }
        return v.subviews.flatMap { surfaces($0) }
    }
    let layers = surfaces(view)
    var frames: [(NSView, NSRect, NSImage)] = []
    let deadline = ContinuousClock.now + .seconds(5)
    for case let web as WKWebView in layers {
        while web.isLoading {
            guard ContinuousClock.now < deadline else { throw WireError.invalid("WebKit preview timed out") }
            try await Task.sleep(for: .milliseconds(25))
        }
        let image = try await web.takeSnapshot(configuration: nil)
        frames.append((web, web.bounds, image))
    }
    guard window.contentView === view, !window.isVisible, !NSApp.isActive else {
        throw WireError.invalid("Preview host changed during capture")
    }
    for case let canvas as Canvas in layers {
        guard let driver = canvas.delegate as? MetalSurface.Driver else { throw WireError.invalid("Missing Metal driver") }
        let image = try driver.preview(size: canvas.convertToBacking(canvas.bounds).size)
        frames.append((canvas, canvas.bounds, NSImage(cgImage: image, size: canvas.bounds.size)))
    }
    for case let pdf as PDFView in layers {
        // An offscreen PDFView can lay out its tiles without ever painting
        // them. Use the actual page positions, including zoom and scrolling.
        for page in pdf.visiblePages {
            let box = pdf.displayBox
            let rect = pdf.convert(page.bounds(for: box), from: page).standardized
            guard rect.intersects(pdf.visibleRect), !rect.isEmpty else { continue }
            let size = pdf.convertToBacking(rect).size
            let scale = min(1, 4096 / max(size.width, size.height))
            let pixels = NSSize(width: size.width * scale, height: size.height * scale)
            frames.append((pdf, rect, page.thumbnail(of: pixels, for: box)))
        }
    }
    // A source list inside the system sidebar glass draws in a separate
    // compositing layer. Capture the visible rows at their real scroll offset.
    for case let outline as NSOutlineView in layers {
        let rect = outline.visibleRect.intersection(outline.bounds)
        guard !rect.isEmpty, let scroll = outline.enclosingScrollView, let parent = scroll.superview,
              let image = outline.bitmapImageRepForCachingDisplay(in: rect) else { continue }
        // A source-list selection normally provides a mask to the compositor.
        // Ask AppKit for its ordinary selection background for this draw only.
        let style = outline.selectionHighlightStyle
        outline.selectionHighlightStyle = .regular
        defer { outline.selectionHighlightStyle = style }
        outline.cacheDisplay(in: rect, to: image)
        let rows = NSImage(size: rect.size)
        rows.addRepresentation(image)
        frames.append((parent, outline.convert(rect, to: parent), rows))
    }
    var inserts: [NSImageView] = []
    defer { for overlay in inserts { overlay.removeFromSuperview() } }
    for (target, rect, image) in frames {
        guard target.window === window else { throw WireError.invalid("Preview surface was removed") }
        let overlay = NSImageView(frame: rect)
        overlay.imageScaling = .scaleAxesIndependently
        overlay.image = image
        target.addSubview(overlay)
        inserts.append(overlay)
    }
    let rect = capture.bounds
    guard rect.width > 0, rect.height > 0,
          let bitmap = capture.bitmapImageRepForCachingDisplay(in: rect)
    else { throw WireError.invalid("no drawable content") }
    capture.cacheDisplay(in: rect, to: bitmap)
    guard let context = NSGraphicsContext(bitmapImageRep: bitmap) else { throw WireError.invalid("Preview background") }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    window.effectiveAppearance.performAsCurrentDrawingAppearance {
        window.backgroundColor.setFill()
        NSRect(origin: .zero, size: bitmap.size).fill(using: .destinationOver)
    }
    NSGraphicsContext.restoreGraphicsState()
    return bitmap
}

/// A development snapshot is scoped to this host's own window.
@MainActor
package func snapshotIfRequested(_ window: NSWindow) {
    _ = scheduleSnapshot(window, environment: ProcessInfo.processInfo.environment,
                         offscreen: WindowPresentation.offscreen)
}

@MainActor
func scheduleSnapshot(_ window: NSWindow, environment: [String: String], offscreen: Bool) -> Task<Void, Never>? {
    guard let file = environment["FOREIGN_VIEWS_SNAPSHOT"], file.hasSuffix(".png") else { return nil }
    let delay = max(0.05, min(Double(environment["FOREIGN_VIEWS_SNAPSHOT_DELAY"] ?? "") ?? 1.25, 60))
    let destination = URL(fileURLWithPath: file)
    return Task { @MainActor [weak window] in
        do {
            try await Task.sleep(for: .seconds(delay))
            if offscreen {
                guard let window else { return }
                let bitmap = try await offscreenBitmap(window)
                try previewPNG(bitmap).write(to: destination, options: .atomic)
                print("[snapshot] Saved offscreen content at \(bitmap.pixelsWide)×\(bitmap.pixelsHigh)")
            } else {
                try await saveWindowFrame(to: destination) { window?.isVisible == true ? window : nil }
            }
        } catch {
            print("[snapshot] \(error)")
        }
    }
}

func previewPNG(_ bitmap: NSBitmapImageRep) throws -> Data {
    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        throw WireError.invalid("could not encode the preview")
    }
    return png
}

// Reacquire the window on each attempt. Closing the window cancels the
// retry sequence without keeping its views alive across the delay.
@MainActor
func saveWindowFrame(to destination: URL,
                     capture: @MainActor (NSWindow) async throws -> NSBitmapImageRep? = windowFrame,
                     window: () -> NSWindow?) async throws {
    for attempt in 0..<12 {
        if attempt > 0 { try await Task.sleep(for: .milliseconds(180)) }
        guard let window = window() else { return }
        guard let bitmap = try await capture(window), coversWindow(bitmap) else { continue }
        guard let png = bitmap.representation(using: .png, properties: [:]) else { return }
        try png.write(to: destination, options: .atomic)
        print("[snapshot] Saved \(bitmap.pixelsWide)×\(bitmap.pixelsHigh) to \(destination.path)")
        return
    }
    print("[snapshot] No complete window frame. Keep the demo visible and try again.")
}

@MainActor
func windowFrame(_ window: NSWindow) async throws -> NSBitmapImageRep? {
    let content = try await SCShareableContent.currentProcess
    guard let source = content.windows.first(where: { $0.windowID == window.windowNumber }) else { return nil }
    let filter = SCContentFilter(desktopIndependentWindow: source)
    let configuration = SCStreamConfiguration()
    let frame = window.frame
    let scale = window.backingScaleFactor
    configuration.width = Int(frame.width * scale)
    configuration.height = Int(frame.height * scale)
    configuration.showsCursor = false
    configuration.ignoreShadowsSingleWindow = true
    let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: configuration)
    guard frame.size == window.frame.size, scale == window.backingScaleFactor else { return nil }
    return NSBitmapImageRep(cgImage: image)
}
#endif
