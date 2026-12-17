#if DEBUG
import AppKit
import Testing
import WebKit
@testable import ForeignViewsNative

@MainActor private func previewWindow() -> NSWindow {
    _ = NSApplication.shared
    let rect = NSRect(x: 0, y: 0, width: 280, height: 176)
    let window = WindowPresentation.hiddenWindow(rect: rect, style: [.titled])
    window.isReleasedWhenClosed = false
    window.contentView = NSView(frame: rect)
    window.backgroundColor = .blue
    return window
}

private func temporaryPNG() throws -> URL {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
    return directory.appendingPathComponent("snapshot.png")
}

private final class UnavailableImage: NSBitmapImageRep {
    override func colorAt(x: Int, y: Int) -> NSColor? { nil }
    override func representation(using storageType: NSBitmapImageRep.FileType,
                                 properties: [NSBitmapImageRep.PropertyKey: Any]) -> Data? { nil }
}

@Test func snapshotCaptureRejectsUnreadablePixelsAndUnavailablePNG() throws {
    let bitmap = try #require(UnavailableImage(bitmapDataPlanes: nil, pixelsWide: 16, pixelsHigh: 16,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0))
    #expect(!coversWindow(bitmap))
    #expect(throws: WireError.self) { _ = try previewPNG(bitmap) }
}

@Test @MainActor func snapshotCaptureRejectsAReplacementHostDuringWebKitRendering() async throws {
    let window = previewWindow()
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .nonPersistent()
    let web = WKWebView(frame: try #require(window.contentView).bounds, configuration: configuration)
    let replacement = NSView(frame: web.frame)
    window.contentView = web
    defer { web.stopLoading(); window.close() }
    web.loadHTMLString("<body style='background:orange'></body>", baseURL: nil)
    let swap = Task { @MainActor in window.contentView = replacement }
    do {
        _ = try await offscreenBitmap(window)
        Issue.record("Captured a detached web view")
    } catch WireError.invalid(let message) {
        #expect(message == "Preview host changed during capture")
    }
    await swap.value
    #expect(window.contentView === replacement)
    #expect(replacement.subviews.isEmpty)
    #expect(!window.isVisible && !window.isKeyWindow && !NSApp.isActive)
}

@Test @MainActor func snapshotCaptureToolbarIncludesWindowFrame() async throws {
    let window = previewWindow()
    defer { window.close() }
    let toolbar = NSToolbar(identifier: "SnapshotCapture")
    window.toolbar = toolbar
    toolbar.insertItem(withItemIdentifier: .flexibleSpace, at: 0)
    toolbar.isVisible = true
    let content = try #require(window.contentView)
    let frame = try #require(content.superview)
    let bitmap = try await offscreenBitmap(window)
    #expect(!toolbar.items.isEmpty)
    #expect(bitmap.pixelsHigh == Int(frame.convertToBacking(frame.bounds).height))
    #expect(bitmap.pixelsHigh > Int(content.convertToBacking(content.bounds).height))
    #expect(!window.isVisible && !window.isKeyWindow && !NSApp.isActive)
}

@Test @MainActor func snapshotCaptureSchedulesOnlyRequestedPNGAndRespectsClosure() async throws {
    let output = try temporaryPNG()
    let window = previewWindow()
    defer { try? FileManager.default.removeItem(at: output.deletingLastPathComponent()); window.close() }
    if ProcessInfo.processInfo.environment["FOREIGN_VIEWS_SNAPSHOT"] == nil { snapshotIfRequested(window) }
    #expect(scheduleSnapshot(window, environment: [:], offscreen: true) == nil)
    #expect(scheduleSnapshot(window, environment: ["FOREIGN_VIEWS_SNAPSHOT": output.path + ".txt"], offscreen: true) == nil)
    let request = ["FOREIGN_VIEWS_SNAPSHOT": output.path, "FOREIGN_VIEWS_SNAPSHOT_DELAY": "-1"]
    let hidden = try #require(scheduleSnapshot(window, environment: request, offscreen: false))
    await hidden.value
    #expect(!FileManager.default.fileExists(atPath: output.path))

    let started = ContinuousClock.now
    let capture = try #require(scheduleSnapshot(window, environment: request, offscreen: true))
    await capture.value
    #expect(ContinuousClock.now - started >= .milliseconds(45))
    let data = try Data(contentsOf: output)
    let image = try #require(NSBitmapImageRep(data: data))
    #expect(coversWindow(image))
    let center = try #require(image.colorAt(x: image.pixelsWide / 2, y: image.pixelsHigh / 2)?.usingColorSpace(.sRGB))
    #expect(center.blueComponent > 0.75 && center.redComponent < 0.25)
    let cancelled = try #require(scheduleSnapshot(window, environment: ["FOREIGN_VIEWS_SNAPSHOT": output.path], offscreen: true))
    cancelled.cancel()
    await cancelled.value
    #expect(try Data(contentsOf: output) == data)
    #expect(!window.isVisible && !window.isKeyWindow && !NSApp.isActive)
}

@Test func snapshotCaptureOnlyReadsItsOwnHiddenWindow() async throws {
    try await inIsolatedApplication("snapshotCaptureOnlyReadsItsOwnHiddenWindow") {
        let window = previewWindow()
        defer { window.close() }
        try #require(!window.isVisible && !window.isKeyWindow && !NSApp.isActive)
        window.displayIfNeeded()
        // ScreenCaptureKit lists the test's own backed NSWindow even while it is
        // hidden. The filter must target that window alone, never the display.
        let image = try #require(try await windowFrame(window))
        try #require(image.pixelsWide == Int(window.frame.width * window.backingScaleFactor))
        try #require(image.pixelsHigh == Int(window.frame.height * window.backingScaleFactor))
        try #require(!window.isVisible && !window.isKeyWindow && !NSApp.isActive)
    }
}

@Test @MainActor func snapshotCaptureRetriesPartialFramesBeforeAtomicWrite() async throws {
    let output = try temporaryPNG()
    let window = previewWindow()
    defer { try? FileManager.default.removeItem(at: output.deletingLastPathComponent()); window.close() }
    let bitmap = try await offscreenBitmap(window)
    let context = try #require(CGContext(data: nil, width: 64, height: 48, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    context.setFillColor(red: 0, green: 0, blue: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: 32, height: 24))
    let partial = NSBitmapImageRep(cgImage: try #require(context.makeImage()))
    try #require(!coversWindow(partial) && coversWindow(bitmap))
    var attempts = 0
    try await saveWindowFrame(to: output, capture: { candidate in
        #expect(candidate === window)
        #expect(!FileManager.default.fileExists(atPath: output.path))
        attempts += 1
        if attempts == 1 { return nil }
        return attempts == 2 ? partial : bitmap
    }, window: { window })
    #expect(attempts == 3)
    let decoded = try #require(NSBitmapImageRep(data: Data(contentsOf: output)))
    #expect(decoded.pixelsWide == bitmap.pixelsWide && coversWindow(decoded))
    let saved = try Data(contentsOf: output)
    attempts = 0
    try await saveWindowFrame(to: output, capture: { _ in attempts += 1; return partial }, window: { window })
    #expect(attempts == 12)
    #expect(try Data(contentsOf: output) == saved)
}
#endif
