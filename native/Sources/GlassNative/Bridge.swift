import AppKit
import SwiftUI

@MainActor
private final class Host: NSObject, NSWindowDelegate {
    static let shared = Host()
    var window: NSWindow?
    var tree: Tree?
    var running = false
    let notice = Notice()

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

        let mounted = Tree(sink: sink)
        tree = mounted
        let rect = NSRect(x: 0, y: 0, width: spec.width, height: spec.height)
        let panel = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        panel.title = spec.title
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        panel.appearance = NSAppearance(named: spec.appearance == "dark" ? .darkAqua : .aqua)
        panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        if let background = spec.background {
            panel.backgroundColor = NSColor(Color(rgb: background))
        }
        let hosting = NSHostingView(rootView: SceneHost(root: mounted.root, notice: notice))
        hosting.safeAreaRegions = []
        panel.contentView = hosting
        panel.contentMinSize = NSSize(width: spec.minWidth ?? spec.width, height: spec.minHeight ?? spec.height)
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

@_cdecl("ui_version")
public func uiVersion() -> UInt32 { schemaVersion }

// Bun invokes this C ABI on the main thread. No blocking NSApp.run() call.
@MainActor @_cdecl("ui_open")
public func uiOpen(_ json: UnsafePointer<CChar>, _ sink: @escaping EventSink) -> Int32 {
    autoreleasepool {
        do {
            let spec = try JSONDecoder().decode(WindowSpec.self, from: Data(bytes: json, count: strlen(json)))
            guard spec.width > 0, spec.height > 0, (spec.minWidth ?? 1) > 0, (spec.minHeight ?? 1) > 0
            else { return 0 }
            Host.shared.open(spec, sink: sink)
            return 1
        } catch { print(error); return 0 }
    }
}

@MainActor @_cdecl("ui_apply")
public func uiApply(_ bytes: UnsafeRawPointer, _ count: UInt32) -> Int32 {
    autoreleasepool {
        guard let tree = Host.shared.tree, count <= 64 * 1024 * 1024 else { return 0 }
        do {
            try tree.apply(UnsafeRawBufferPointer(start: bytes, count: Int(count)))
            return 1
        } catch { print("Rejected Glasswave packet", error); return 0 }
    }
}

@MainActor @_cdecl("ui_report")
public func uiReport(_ message: UnsafePointer<CChar>) {
    Host.shared.notice.message = String(cString: message)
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
        host.tree = nil
    }
}
