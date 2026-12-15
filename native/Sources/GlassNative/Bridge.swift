import AppKit
import SwiftUI

@MainActor
private final class Host: NSObject, NSWindowDelegate {
    static let shared = Host()
    var window: NSWindow?
    var root: Element?
    var running = false

    func open(_ spec: WindowSpec, sink: @escaping EventSink) {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let menus = NSMenu()
        let main = NSMenu(title: spec.title)
        main.addItem(withTitle: "Quit \(spec.title)", action: #selector(closeWindow), keyEquivalent: "q").target = self
        menus.addItem(withTitle: spec.title, action: nil, keyEquivalent: "").submenu = main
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

        let element = Element(spec.root, sink: sink)
        root = element
        let rect = NSRect(x: 0, y: 0, width: spec.width, height: spec.height)
        let panel = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        panel.title = spec.title
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        panel.appearance = NSAppearance(named: spec.appearance == "dark" ? .darkAqua : .aqua)
        panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        let hosting = NSHostingView(rootView: NativeView(element: element).ignoresSafeArea())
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
@MainActor @_cdecl("ui_open")
public func uiOpen(_ json: UnsafePointer<CChar>, _ sink: @escaping EventSink) -> Int32 {
    autoreleasepool {
        do {
            let spec = try JSONDecoder().decode(WindowSpec.self, from: Data(bytes: json, count: strlen(json)))
            Host.shared.open(spec, sink: sink)
            return 1
        } catch { print(error); return 0 }
    }
}

@MainActor @_cdecl("ui_render")
public func uiRender(_ json: UnsafePointer<CChar>) -> Int32 {
    autoreleasepool {
        do {
            let node = try JSONDecoder().decode(Node.self, from: Data(bytes: json, count: strlen(json)))
            guard let root = Host.shared.root, root.kind == node.kind else { return 0 }
            root.reconcile(node)
            return 1
        } catch { print(error); return 0 }
    }
}

@MainActor @_cdecl("ui_step")
public func uiStep() -> Int32 {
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

@MainActor @_cdecl("ui_close")
public func uiClose() {
    autoreleasepool {
        let host = Host.shared
        host.window?.close()
        host.window?.contentView = nil
        host.window = nil
        host.root = nil
    }
}
