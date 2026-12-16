import AppKit
import SwiftUI

extension WindowSpec {
    static func decode(_ data: Data) throws -> WindowSpec {
        let spec = try JSONDecoder().decode(WindowSpec.self, from: data)
        guard spec.width > 0, spec.height > 0, (spec.minWidth ?? 1) > 0, (spec.minHeight ?? 1) > 0
        else { throw WireError.invalid("window size") }
        return spec
    }
}

/// Bun and the standalone JavaScriptCore executable share exactly the same
/// menus, native view hierarchy, resize policy and initial presentation.
@MainActor enum WindowPresentation {
    static func make(_ spec: WindowSpec, tree mounted: Tree, delegate: NSWindowDelegate, notice: Notice,
                     finishLaunching: Bool, close: @escaping () -> Void) -> NSWindow {
        let app = NSApplication.shared
        let menus = ApplicationMenus(title: spec.title, close: close)
        app.mainMenu = menus.bar
        if finishLaunching { app.finishLaunching() }
        mounted.menus = menus
        let rect = NSRect(x: 0, y: 0, width: spec.width, height: spec.height)
        let panel = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        panel.title = spec.title
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        if spec.trafficLights == "inset" {
            // Use AppKit's full-height toolbar to place the standard, clickable
            // window buttons at the same inset as a native split-view window.
            let toolbar = NSToolbar(identifier: "ForeignViewsInset")
            panel.toolbarStyle = .unified
            panel.toolbar = toolbar
            panel.titlebarSeparatorStyle = .none
        }
        panel.appearance = NSAppearance(named: spec.appearance == "dark" ? .darkAqua : .aqua)
        panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false
        panel.delegate = delegate
        if let background = spec.background {
            panel.backgroundColor = NSColor(Color(rgb: background))
        }
        if spec.host == "appkit" {
            let content = WindowContent(frame: rect)
            mounted.content = content
            panel.contentViewController = content.makeController()
        } else {
            let hosting = NSHostingView(rootView: SceneHost(root: mounted.root, notice: notice))
            hosting.safeAreaRegions = []
            panel.contentView = hosting
        }
        panel.contentMinSize = NSSize(width: spec.minWidth ?? spec.width, height: spec.minHeight ?? spec.height)
        panel.setContentSize(rect.size)
        panel.center()
        return panel
    }

    static func show(_ panel: NSWindow) {
        panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(nil)
        NSApplication.shared.activate(ignoringOtherApps: true)
    }
}
