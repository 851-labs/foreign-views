import AppKit
import SwiftUI

// Keep process-wide activation and menu ownership separate from window layout.
@MainActor protocol WindowApplication: AnyObject {
    var mainMenu: NSMenu? { get set }
    func finishLaunching()
    func setActivationPolicy(_ policy: NSApplication.ActivationPolicy) -> Bool
    func activationPolicy() -> NSApplication.ActivationPolicy
    func activate(ignoringOtherApps flag: Bool)
}

extension NSApplication: WindowApplication {}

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
@MainActor package enum WindowPresentation {
    // Process-scoped so the host can choose its policy before AppKit launches,
    // including when JavaScriptCore has not yet evaluated the window options.
    package static let offscreen = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_OFFSCREEN"] == "1"

    package static func prepare(_ app: NSApplication) -> Bool {
        prepare(app, offscreen: offscreen)
    }

    static func prepare(_ app: any WindowApplication, offscreen: Bool) -> Bool {
        if offscreen {
            return app.setActivationPolicy(.accessory) && app.activationPolicy() == .accessory
        }
        _ = app.setActivationPolicy(.regular)
        return true
    }

    package static func hiddenWindow(rect: NSRect, style: NSWindow.StyleMask) -> NSWindow {
        let window = OffscreenWindow(contentRect: rect, styleMask: style, backing: .buffered, defer: false)
        window.isRestorable = false
        return window
    }

    static func make(_ spec: WindowSpec, tree mounted: Tree, delegate: NSWindowDelegate, notice: Notice,
                     finishLaunching: Bool, app: any WindowApplication = NSApplication.shared,
                     offscreen: Bool = WindowPresentation.offscreen, close: @escaping () -> Void) -> NSWindow {
        let menus = ApplicationMenus(title: spec.title, close: close)
        app.mainMenu = menus.bar
        if finishLaunching { app.finishLaunching() }
        mounted.menus = menus
        let rect = NSRect(x: 0, y: 0, width: spec.width, height: spec.height)
        let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]
        let panel = offscreen
            ? hiddenWindow(rect: rect, style: style)
            : NSWindow(contentRect: rect, styleMask: style, backing: .buffered, defer: false)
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
        if !offscreen { panel.center() }
        return panel
    }

    static func show(_ panel: NSWindow, app: any WindowApplication = NSApplication.shared,
                     offscreen: Bool = WindowPresentation.offscreen) {
        if offscreen {
            panel.contentView?.layoutSubtreeIfNeeded()
            return
        }
        panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(nil)
        app.activate(ignoringOtherApps: true)
    }
}

// Offscreen checks still need a real responder chain and a sized content
// view. Keep the host out of the window list even if a control requests it.
private final class OffscreenWindow: NSWindow {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func order(_ place: NSWindow.OrderingMode, relativeTo otherWin: Int) {
        if place == .out { super.order(place, relativeTo: otherWin) }
    }
}
