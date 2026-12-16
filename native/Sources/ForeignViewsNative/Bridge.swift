import AppKit
import SwiftUI

@MainActor
private final class Host: NSObject, NSWindowDelegate {
    static let shared = Host()
    var window: NSWindow?
    var tree: Tree?
    var running = false
    let notice = Notice()
    lazy var registry = Result { try NativeRegistry.installed() }
    #if DEBUG
    var firstFrame = true
    #endif

    func open(_ spec: WindowSpec, registry: NativeRegistry, sink: @escaping EventSink) {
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

        #if DEBUG
        firstFrame = true
        #endif
        let mounted = Tree(registry: registry, sink: Scheduler.shared.start(sink))
        #if DEBUG
        mounted.root.inspecting = spec.inspect == true
        #endif
        tree = mounted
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
        panel.delegate = self
        if let background = spec.background {
            panel.backgroundColor = NSColor(Color(rgb: background))
        }
        if spec.host == "appkit" {
            let content = WindowContent()
            mounted.content = content
            panel.contentView = content
        } else {
            let hosting = NSHostingView(rootView: SceneHost(root: mounted.root, notice: notice))
            hosting.safeAreaRegions = []
            panel.contentView = hosting
        }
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
    func windowWillClose(_ notification: Notification) {
        running = false
        Scheduler.shared.wake()
    }
}

@_cdecl("ui_version")
public func uiVersion() -> UInt32 { schemaVersion }

@_cdecl("ui_modules")
public func uiModules(_ destination: sending UnsafeMutableRawPointer?, _ capacity: UInt32) -> Int32 {
    onMain {
        guard let registry = try? Host.shared.registry.get(),
              let json = try? JSONEncoder().encode(registry.capabilities), json.count <= 4 * 1024 * 1024 else { return -1 }
        if let destination, capacity >= json.count {
            json.copyBytes(to: destination.assumingMemoryBound(to: UInt8.self), count: json.count)
        }
        return Int32(json.count)
    }
}

@_cdecl("ui_open")
public func uiOpen(_ json: UnsafePointer<CChar>, _ sink: sending @escaping EventSink) -> Int32 {
    do {
        let spec = try JSONDecoder().decode(WindowSpec.self, from: Data(bytes: json, count: strlen(json)))
        guard spec.width > 0, spec.height > 0, (spec.minWidth ?? 1) > 0, (spec.minHeight ?? 1) > 0
        else { return 0 }
        return onMain {
            guard Host.shared.window == nil else { return 0 }
            let registry: NativeRegistry
            do { registry = try Host.shared.registry.get() }
            catch { print("Failed to register native modules", error); return 0 }
            Host.shared.open(spec, registry: registry, sink: sink)
            return 1
        }
    } catch { print(error); return 0 }
}

@_cdecl("ui_apply")
public func uiApply(_ bytes: sending UnsafeRawPointer, _ count: UInt32) -> Int32 {
    guard count <= 64 * 1024 * 1024 else { return 0 }
    return onMain {
        autoreleasepool {
            guard let tree = Host.shared.tree else { return 0 }
            do {
                try tree.apply(UnsafeRawBufferPointer(start: bytes, count: Int(count)))
                #if DEBUG
                if Host.shared.firstFrame, let window = Host.shared.window {
                    Host.shared.firstFrame = false
                    snapshotIfRequested(window)
                }
                #endif
                return 1
            } catch { print("Rejected Foreign Views packet", error); return 0 }
        }
    }
}

// One fixed-size reply [id, x, y, width, height] from a debug host. This API
// only describes this process's own content view. No system hit testing.
@_cdecl("ui_geometry")
public func uiGeometry(_ byPoint: Int32, _ id: UInt32, _ x: Double, _ y: Double,
                       _ output: sending UnsafeMutablePointer<Double>?) -> Int32 {
    #if DEBUG
    guard let output, x.isFinite, y.isFinite else { return 0 }
    return onMain {
        guard let tree = Host.shared.tree, tree.root.inspecting,
              let view = Host.shared.window?.contentView,
              let match = tree.geometry(in: view, id: id, point: byPoint == 1 ? CGPoint(x: x, y: y) : nil)
        else { return 0 }
        output[0] = Double(match.0)
        output[1] = match.1.minX
        output[2] = match.1.minY
        output[3] = match.1.width
        output[4] = match.1.height
        return 1
    }
    #else
    return 0
    #endif
}

@_cdecl("ui_report")
public func uiReport(_ message: UnsafePointer<CChar>) {
    let text = String(cString: message)
    onMain {
        #if DEBUG
        if let content = Host.shared.tree?.content { content.report(text); return }
        #endif
        Host.shared.notice.message = text
    }
}

@MainActor @_cdecl("ui_wait")
public func uiWait(_ milliseconds: UInt32) -> Int32 {
    autoreleasepool {
        Scheduler.shared.wait(milliseconds: milliseconds, launched: Host.shared.window != nil)
    }
}

@MainActor @_cdecl("ui_request_close")
public func uiRequestClose() -> Int32 {
    guard let window = Host.shared.window else { return 0 }
    window.close()
    return 1
}

@_cdecl("ui_wake_fd")
public func uiWakeFD() -> Int32 {
    onMain { Scheduler.shared.connect(running: Host.shared.running) }
}

@_cdecl("ui_step")
public func uiStep() -> Int32 {
    let batch = onMain { Scheduler.shared.take(running: Host.shared.running) }
    return batch.deliver()
}

@_cdecl("ui_close")
public func uiClose() {
    onMain {
        autoreleasepool {
            let host = Host.shared
            Scheduler.shared.stop()
            host.window?.close()
            host.window?.contentView = nil
            host.window = nil
            host.tree?.dispose()
            host.tree = nil
        }
    }
}
