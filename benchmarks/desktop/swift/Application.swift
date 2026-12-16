import AppKit

@main @MainActor
private final class PulseApp: NSObject, NSApplicationDelegate {
    static func main() {
        let offscreen = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_OFFSCREEN"] == "1"
        #if PULSE_CONTROLS
        precondition(offscreen)
        #endif
        let app = NSApplication.shared
        let policy: NSApplication.ActivationPolicy = offscreen ? .accessory : .regular
        app.setActivationPolicy(policy)
        precondition(app.activationPolicy() == policy)
        let delegate = PulseApp()
        app.delegate = delegate
        app.mainMenu = menuBar()
        app.finishLaunching()

        let bounds = NSRect(origin: .zero, size: size)
        let window = NSWindow(contentRect: bounds,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = "Pulse"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: appearance)
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        window.backgroundColor = background
        let host = content(bounds)
        window.contentView = host
        window.contentMinSize = minimum
        window.setContentSize(size)

        if offscreen {
            host.layoutSubtreeIfNeeded()
            precondition(host.window === window && host.bounds == bounds && !host.subviews.isEmpty)
            #if PULSE_CONTROLS
            verifyControls(in: host)
            #endif
            precondition(!window.isVisible && !window.isKeyWindow && !app.isActive)
            print("pulse-ok")
            return
        }
        window.center()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(nil)
        app.activate()
        withExtendedLifetime((window, delegate)) { app.run() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private static func menuBar() -> NSMenu {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let menu = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = menu
            return menu
        }
        let application = menu("Pulse")
        application.addItem(withTitle: "Hide Pulse", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        application.addItem(.separator())
        application.addItem(withTitle: "Quit Pulse", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Edit")
        edit.addItem(withTitle: "Undo", action: NSSelectorFromString("undo:"), keyEquivalent: "z")
        edit.addItem(withTitle: "Redo", action: NSSelectorFromString("redo:"), keyEquivalent: "z")
            .keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        for (name, key) in [("Cut","x"), ("Copy","c"), ("Paste","v"), ("Select All","a")] {
            let action = NSSelectorFromString(name == "Select All" ? "selectAll:" : name.lowercased() + ":")
            edit.addItem(withTitle: name, action: action, keyEquivalent: key)
        }
        let window = menu("Window")
        window.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        window.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        return bar
    }
}
