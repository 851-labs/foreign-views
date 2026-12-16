import AppKit

// Use the same main menu, full-size content area, appearance and titlebar
// options as the Bun host. Neither native reference links Foreign Views.
@main struct Reference {
    @MainActor static func main() {
        let url = Bundle.main.privateFrameworksURL!.appending(path: "libWindowProbe.dylib")
        guard let library = dlopen(url.path, RTLD_NOW), let install = dlsym(library, "fv_observe_window")
            else { fatalError("Missing window probe") }
        unsafeBitCast(install, to: (@convention(c) () -> Void).self)()

        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let title = "Window Benchmark"
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let menu = NSMenu(title: name)
            bar.addItem(withTitle: name, action: nil, keyEquivalent: "").submenu = menu
            return menu
        }
        menu(title).addItem(withTitle: "Quit \(title)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Edit")
        edit.addItem(withTitle: "Undo", action: NSSelectorFromString("undo:"), keyEquivalent: "z")
        edit.addItem(withTitle: "Redo", action: NSSelectorFromString("redo:"), keyEquivalent: "z")
            .keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        for (name, key) in [("Cut","x"), ("Copy","c"), ("Paste","v"), ("Select All","a")] {
            let action = NSSelectorFromString(name == "Select All" ? "selectAll:" : name.lowercased() + ":")
            edit.addItem(withTitle: name, action: action, keyEquivalent: key)
        }
        let actions = menu("Window")
        actions.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        actions.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        app.mainMenu = bar
        app.finishLaunching()
        let bounds = NSRect(origin: .zero, size: size)
        let window = NSWindow(contentRect: bounds,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = title
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: appearance)
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        window.backgroundColor = background
        window.contentView = content(bounds)
        window.contentMinSize = minimum
        window.setContentSize(size)
        window.center()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(nil)
        app.activate()
        withExtendedLifetime(window) { app.run() }
    }
}
