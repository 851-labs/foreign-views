import ForeignViewsNative
import SwiftUI

/// Run a standalone SwiftUI verification process without launching a Window
/// scene. Decide at the executable entry point, before calling App.main().
/// The view must terminate the check or close its window when it finishes.
@MainActor public enum OffscreenHost {
    public static var isRequested: Bool { WindowPresentation.offscreen }

    public static func run<Content: View>(size: CGSize, @ViewBuilder content: () -> Content) {
        run(size: size, prepare: WindowPresentation.prepare, content: content)
    }

    static func run<Content: View>(size: CGSize, prepare: @MainActor (NSApplication) -> Bool,
                                   @ViewBuilder content: () -> Content) {
        let app = NSApplication.shared
        guard isRequested, prepare(app) else {
            FileHandle.standardError.write(Data("Foreign Views · offscreen host was not enabled\n".utf8))
            exit(EXIT_FAILURE)
        }
        let window = WindowPresentation.hiddenWindow(
            rect: NSRect(origin: .zero, size: size), style: [.titled, .closable, .fullSizeContentView])
        window.isReleasedWhenClosed = false
        let delegate = CloseDelegate()
        window.delegate = delegate
        let view = NSHostingView(rootView: content())
        view.safeAreaRegions = []
        window.contentView = view
        window.setContentSize(size)
        view.layoutSubtreeIfNeeded()
        #if DEBUG
        snapshotIfRequested(window)
        #endif
        withExtendedLifetime((window, delegate)) { app.run() }
    }
}

@MainActor private final class CloseDelegate: NSObject, NSWindowDelegate {
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
}
