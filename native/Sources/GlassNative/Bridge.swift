import AppKit
import SwiftUI

@MainActor
private final class Host: NSObject, NSWindowDelegate {
    static let shared = Host()
    var window: NSWindow?
    var model: Demo?
    var running = false

    func open(_ callback: @escaping Counter) {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let menus = NSMenu()
        let main = NSMenu(title: "Glasswave")
        main.addItem(withTitle: "Quit Glasswave", action: #selector(closeWindow), keyEquivalent: "q").target = self
        menus.addItem(withTitle: "Glasswave", action: nil, keyEquivalent: "").submenu = main
        let edit = NSMenu(title: "Edit")
        for (name, key) in [("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(name == "Select All" ? "selectAll:" : name.lowercased() + ":"), keyEquivalent: key)
        }
        menus.addItem(withTitle: "Edit", action: nil, keyEquivalent: "").submenu = edit
        let windows = NSMenu(title: "Window")
        windows.addItem(withTitle: "Close", action: #selector(closeWindow), keyEquivalent: "w").target = self
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        menus.addItem(withTitle: "Window", action: nil, keyEquivalent: "").submenu = windows
        app.mainMenu = menus
        app.finishLaunching()

        let demo = Demo(callback)
        model = demo
        let rect = NSRect(x: 0, y: 0, width: 460, height: 520)
        let panel = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        panel.title = "Glasswave"
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        panel.appearance = NSAppearance(named: .aqua)
        panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        let hosting = NSHostingView(rootView: GlassView(demo: demo))
        hosting.safeAreaRegions = []
        panel.contentView = hosting
        panel.contentMinSize = rect.size
        panel.setContentSize(rect.size)
        panel.center()
        window = panel
        running = true
        panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(nil)
        app.activate(ignoringOtherApps: true)
    }

    @objc func closeWindow() { window?.close() }
    func windowWillClose(_ notification: Notification) { running = false }
}

// Bun invokes this C ABI on the main thread. No blocking NSApp.run() call.
@MainActor @_cdecl("glass_open")
public func glassOpen(_ callback: @escaping Counter) {
    autoreleasepool { Host.shared.open(callback) }
}

@MainActor @_cdecl("glass_tick")
public func glassTick(_ tick: Int32) { Host.shared.model?.tick = tick }

@MainActor @_cdecl("glass_step")
public func glassStep() -> Int32 {
    autoreleasepool {
        let app = NSApplication.shared
        // Bound the work so Bun's timers can run even under heavy mouse input.
        for _ in 0..<64 {
            guard let event = app.nextEvent(matching: .any, until: .distantPast, inMode: .default, dequeue: true) else { break }
            app.sendEvent(event)
        }
        app.updateWindows()
        return Host.shared.running ? 1 : 0
    }
}

@MainActor @_cdecl("glass_close")
public func glassClose() {
    autoreleasepool {
        let host = Host.shared
        host.window?.close()
        host.window?.contentView = nil
        host.window = nil
        host.model = nil
    }
}
