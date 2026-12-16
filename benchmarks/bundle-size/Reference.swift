import AppKit
import SwiftUI

/// Reference executables link only Apple frameworks. No SDK, JavaScript or benchmark dylib.
@main struct Reference {
    @MainActor static func main() {
        let offscreen = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_OFFSCREEN"] == "1"
        let app = NSApplication.shared
        precondition(app.setActivationPolicy(offscreen ? .accessory : .regular))
        let menu = NSMenu()
        let commands = NSMenu()
        let application = NSMenuItem()
        menu.addItem(application)
        application.submenu = commands
        commands.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu()
        let editItem = NSMenuItem()
        editItem.title = "Edit"
        menu.addItem(editItem)
        editItem.submenu = edit
        for (title, key) in [("Cut","x"), ("Copy","c"), ("Paste","v"), ("Select All","a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(key == "a" ? "selectAll:" : title.lowercased() + ":"),
                         keyEquivalent: key)
        }
        app.mainMenu = menu
        app.finishLaunching()
        #if MAIL
        let size = NSSize(width: 1512, height: 949)
        let host = NSHostingController(rootView: Mail())
        #else
        let size = NSSize(width: 380, height: 240)
        let host = NSHostingController(rootView: Text(verbatim: "Hello").font(.system(size: 13))
            .frame(maxWidth: .infinity, maxHeight: .infinity))
        #endif
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.titleVisibility = .hidden
        window.isReleasedWhenClosed = false
        #if MAIL
        window.title = "Mail"
        window.appearance = NSAppearance(named: .darkAqua)
        window.contentMinSize = NSSize(width: 1160, height: 540)
        #else
        window.title = "Tiny"
        window.appearance = NSAppearance(named: .aqua)
        window.contentMinSize = size
        #endif
        window.contentViewController = host
        window.setContentSize(size)
        if offscreen {
            host.view.layoutSubtreeIfNeeded()
            precondition(host.view.bounds.width > 0 && !window.isVisible)
            print("Laid out \(window.title) offscreen")
            return
        }
        window.center()
        window.makeKeyAndOrderFront(nil)
        withExtendedLifetime(window) { app.run() }
    }
}
