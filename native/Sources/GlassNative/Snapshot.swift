#if DEBUG
import AppKit
import ScreenCaptureKit

/// A development snapshot is scoped to this host's own window, including
/// SwiftUI glass, Metal and WebKit. No desktop or other app is captured.
@MainActor
func snapshotIfRequested(_ window: NSWindow) {
    let env = ProcessInfo.processInfo.environment
    guard let file = env["GLASSWAVE_SNAPSHOT"], file.hasSuffix(".png") else { return }
    let delay = max(0.05, min(Double(env["GLASSWAVE_SNAPSHOT_DELAY"] ?? "") ?? 1.25, 60))
    Task { @MainActor [weak window] in
        do {
            try await Task.sleep(for: .seconds(delay))
            guard let window, window.isVisible else { return }
            let content = try await SCShareableContent.currentProcess
            guard let source = content.windows.first(where: { $0.windowID == window.windowNumber }) else {
                print("[snapshot] Window unavailable")
                return
            }
            let filter = SCContentFilter(desktopIndependentWindow: source)
            let configuration = SCStreamConfiguration()
            configuration.width = Int(window.frame.width * window.backingScaleFactor)
            configuration.height = Int(window.frame.height * window.backingScaleFactor)
            configuration.showsCursor = false
            configuration.ignoreShadowsSingleWindow = true
            let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: configuration)
            let bitmap = NSBitmapImageRep(cgImage: image)
            guard let png = bitmap.representation(using: .png, properties: [:]) else { return }
            try png.write(to: URL(fileURLWithPath: file), options: .atomic)
            print("[snapshot] Saved \(image.width)×\(image.height) to \(file)")
        } catch {
            print("[snapshot] \(error.localizedDescription)")
        }
    }
}
#endif
