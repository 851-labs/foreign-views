#if DEBUG
import AppKit
import ScreenCaptureKit

// While a window is moving or opening the compositor may supply a thumbnail
// in one corner of a transparent frame. Foreign Views windows have opaque interiors.
// Check the middle of each edge just inside the rounded corners.
func coversWindow(_ bitmap: NSBitmapImageRep) -> Bool {
    let x = bitmap.pixelsWide, y = bitmap.pixelsHigh
    guard x > 0, y > 0 else { return false }
    return [(x / 16, y / 2), (x * 15 / 16, y / 2), (x / 2, y / 16), (x / 2, y * 15 / 16)]
        .allSatisfy { (bitmap.colorAt(x: $0.0, y: $0.1)?.alphaComponent ?? 0) > 0 }
}

/// A development snapshot is scoped to this host's own window, including
/// SwiftUI glass, Metal and WebKit. No desktop or other app is captured.
@MainActor
package func snapshotIfRequested(_ window: NSWindow) {
    let env = ProcessInfo.processInfo.environment
    guard let file = env["FOREIGN_VIEWS_SNAPSHOT"], file.hasSuffix(".png") else { return }
    let delay = max(0.05, min(Double(env["FOREIGN_VIEWS_SNAPSHOT_DELAY"] ?? "") ?? 1.25, 60))
    Task { @MainActor [weak window] in
        do {
            try await Task.sleep(for: .seconds(delay))
            for attempt in 0..<12 {
                if attempt > 0 { try await Task.sleep(for: .milliseconds(180)) }
                guard let window, window.isVisible else { return }
                let content = try await SCShareableContent.currentProcess
                guard let source = content.windows.first(where: { $0.windowID == window.windowNumber }) else { continue }
                let filter = SCContentFilter(desktopIndependentWindow: source)
                let configuration = SCStreamConfiguration()
                let frame = window.frame
                let scale = window.backingScaleFactor
                configuration.width = Int(frame.width * scale)
                configuration.height = Int(frame.height * scale)
                configuration.showsCursor = false
                configuration.ignoreShadowsSingleWindow = true
                let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: configuration)
                guard frame.size == window.frame.size, scale == window.backingScaleFactor else { continue }
                let bitmap = NSBitmapImageRep(cgImage: image)
                guard coversWindow(bitmap) else { continue }
                guard let png = bitmap.representation(using: .png, properties: [:]) else { return }
                try png.write(to: URL(fileURLWithPath: file), options: .atomic)
                print("[snapshot] Saved \(image.width)×\(image.height) to \(file)")
                return
            }
            print("[snapshot] No complete window frame. Keep the demo visible and try again.")
        } catch {
            print("[snapshot] \(error.localizedDescription)")
        }
    }
}
#endif
