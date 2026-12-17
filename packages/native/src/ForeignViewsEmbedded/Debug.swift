#if DEBUG
import AppKit
import ForeignViewsNative

/// Opt in to the same self-window snapshot as the Bun development host.
/// Only saves an image when FOREIGN_VIEWS_SNAPSHOT names a PNG.
@MainActor public enum EmbeddedDebug {
    public static func snapshotIfRequested(_ window: NSWindow) {
        ForeignViewsNative.snapshotIfRequested(window)
    }
}
#endif
