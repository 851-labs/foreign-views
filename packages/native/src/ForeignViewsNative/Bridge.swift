import AppKit

@MainActor
final class Host: NSObject, NSWindowDelegate, NSApplicationDelegate {
    static let shared = Host()
    var window: NSWindow?
    var tree: Tree?
    var running = false
    private var worker = false
    private(set) var pendingQuit: (deadline: Timer, reply: (Bool) -> Void)?
    var beforeDirectQuit: (@convention(c) () -> Void)?
    let notice = Notice()
    lazy var registry = Result { try NativeRegistry.installed() }
    #if DEBUG
    var firstFrame = true
    #endif

    func open(_ spec: WindowSpec, registry: NativeRegistry, sink: @escaping EventSink, worker: Bool) {
        self.worker = worker
        let app = NSApplication.shared
        if app.delegate == nil { app.delegate = self }
        let mounted = Tree(registry: registry, sink: Scheduler.shared.start(worker: worker, sink))
        #if DEBUG
        firstFrame = true
        mounted.root.inspecting = spec.inspect == true
        #endif
        tree = mounted
        let panel = WindowPresentation.make(spec, tree: mounted, delegate: self, notice: notice,
                                            finishLaunching: !worker) { [weak self] in self?.window?.close() }
        window = panel
        running = true
        WindowPresentation.show(panel)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        shouldTerminate(reply: sender.reply(toApplicationShouldTerminate:))
    }

    // Keep the acknowledgment with the request, including the fallback when
    // a worker is unable to acknowledge during AppKit's modal termination loop.
    func shouldTerminate(reply: @escaping (Bool) -> Void) -> NSApplication.TerminateReply {
        guard window != nil else { return .terminateNow }
        running = false
        if !worker {
            // AppKit cannot yield to the Bun main loop once termination
            // starts. This registered callback belongs to this very thread.
            beforeDirectQuit?()
            close()
            return .terminateNow
        }
        if pendingQuit == nil {
            Scheduler.shared.wake()
            // A worker stuck in user code cannot acknowledge termination.
            let timeout = Timer(fire: Date(timeIntervalSinceNow: 2), interval: 0, repeats: false) { [weak self] _ in
                MainActor.assumeIsolated {
                    guard let self, self.pendingQuit != nil else { return }
                    FileHandle.standardError.write(Data("Foreign Views · worker did not finish before Quit\n".utf8))
                    self.close()
                }
            }
            pendingQuit = (timeout, reply)
            RunLoop.main.add(timeout, forMode: .modalPanel)
        }
        return .terminateLater
    }

    private func replyToQuit() {
        guard let pending = pendingQuit else { return }
        pendingQuit = nil
        pending.deadline.invalidate()
        pending.reply(true)
    }

    func close() {
        beforeDirectQuit = nil
        Scheduler.shared.stop()
        window?.close()
        window?.contentViewController = nil
        window?.contentView = nil
        window = nil
        tree?.dispose()
        tree = nil
        let app = NSApplication.shared
        app.mainMenu = nil
        if app.delegate === self { app.delegate = nil }
        replyToQuit()
    }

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
        let spec = try WindowSpec.decode(Data(bytes: json, count: strlen(json)))
        // Check the callback's owner before crossing to the main actor.
        let worker = !Thread.isMainThread
        return onMain {
            guard Host.shared.window == nil else { return 0 }
            let registry: NativeRegistry
            do { registry = try Host.shared.registry.get() }
            catch { print("Failed to register native modules", error); return 0 }
            guard WindowPresentation.prepare(NSApplication.shared) else { return 0 }
            Host.shared.open(spec, registry: registry, sink: sink, worker: worker)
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
                if Host.shared.firstFrame, !tree.root.children.isEmpty, let window = Host.shared.window {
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

@MainActor @_cdecl("ui_direct_quit")
public func uiDirectQuit(_ unmount: @escaping @convention(c) () -> Void) {
    Host.shared.beforeDirectQuit = unmount
}

@_cdecl("ui_close")
public func uiClose() {
    onMain { autoreleasepool { Host.shared.close() } }
}
