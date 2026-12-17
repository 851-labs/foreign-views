import AppKit
import ForeignViewsNative

/// Entry point for a local .app built with --jsc. A SwiftUI panel never
/// instantiates this delegate or acquires access to application menus.
@MainActor package enum Standalone {
    // An executable may take the same bounded commit log as the CLI
    // without routing it through stdout. The sink runs on the script queue.
    package static func run(trace: (@Sendable (String) -> Void)? = nil) {
        let delegate = WindowDelegate(trace: trace)
        run(delegate)
    }

    static func run(_ delegate: WindowDelegate,
                    prepare: @MainActor (NSApplication) -> Bool = WindowPresentation.prepare) {
        let app = NSApplication.shared
        if delegate.trace == nil, !(ProcessInfo.processInfo.environment["FOREIGN_VIEWS_TRACE"] ?? "").isEmpty {
            delegate.trace = { record in
                FileHandle.standardOutput.write(Data(("commit " + record + "\n").utf8))
            }
        }
        guard prepare(app) else {
            FileHandle.standardError.write(Data("Foreign Views · unable to start offscreen\n".utf8))
            exit(EXIT_FAILURE)
        }
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}

@MainActor final class WindowDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    typealias SendEvent = @MainActor (UInt32, UInt32, Double, Double, String) -> Void
    typealias MakeSurface = @MainActor (@escaping SendEvent) throws -> EmbeddedSurface
    private let script: URL?
    private let makeSurface: MakeSurface
    var trace: (@Sendable (String) -> Void)?
    private var worker: ScriptWorker?
    private var surface: EmbeddedSurface?
    private var window: NSWindow?
    private var signals: [DispatchSourceSignal] = []
    private var stopping = false
    private var awaitingReply = false
    private var finished = false
    private var failed = false

    init(script: URL? = Bundle.main.url(forResource: "Main", withExtension: "js"),
         trace: (@Sendable (String) -> Void)? = nil,
         makeSurface: @escaping MakeSurface = { try EmbeddedSurface(ownsWindow: true, send: $0) }) {
        self.script = script
        self.trace = trace
        self.makeSurface = makeSurface
    }

    var windowHooks: ScriptWorker.WindowHooks {
        ScriptWorker.WindowHooks(open: { [weak self] json in
            self?.open(json) ?? "Application closed"
        }, close: { [weak self] in self?.quit() }, trace: trace)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        for number in [SIGINT, SIGTERM] {
            signal(number, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
            source.setEventHandler { [weak self] in self?.quit() }
            source.resume()
            signals.append(source)
        }
        guard let url = script
        else { fail("Missing bundled Resources/Main.js"); return }
        do {
            let target = try makeSurface { [weak self] node, kind, first, second, text in
                guard let self, !stopping else { return }
                worker?.event(id: node, kind: kind, first: first, second: second, text: text)
            }
            let runtime = ScriptWorker(window: windowHooks, accept: { [weak self] data in
                guard let self, let surface, window != nil else { return "No active window" }
                do { try surface.apply(data); return "" }
                catch { return "Swift rejected a window update. " + String(describing: error) }
            }, output: { [weak self] _ in self?.fail("A standalone window has no panel receiver") },
               failure: { [weak self] message in self?.fail(message) })
            surface = target
            worker = runtime
            runtime.start(url: url, version: target.version, capabilities: target.capabilities, input: "")
        } catch { fail(String(describing: error)) }
    }

    private func open(_ json: String) -> String {
        guard let surface, window == nil, !stopping else { return "Expected one window per application" }
        do {
            let panel = try surface.makeWindow(json, delegate: self) { [weak self] in self?.quit() }
            window = panel
            surface.show(panel)
            return ""
        } catch { return "Failed to open window. " + String(describing: error) }
    }

    private func fail(_ reason: String) {
        failed = true
        FileHandle.standardError.write(Data(("Foreign Views · " + String(reason.prefix(4096)) + "\n").utf8))
        quit()
    }

    func windowWillClose(_ notification: Notification) { quit() }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if finished { return .terminateNow }
        awaitingReply = true
        quit()
        return .terminateLater
    }

    private func quit() {
        guard !stopping else { return }
        stopping = true
        // Calling terminate() from a dispatch source can block the main queue
        // inside AppKit's modal loop. Let the worker unmount first so its final
        // synchronous commit can still reach the main actor.
        DispatchQueue.global().asyncAfter(deadline: .now() + 2) {
            FileHandle.standardError.write(Data("Foreign Views · timed out while closing the window\n".utf8))
            exit(EXIT_FAILURE)
        }
        if let worker { worker.close { [weak self] in self?.finish() } }
        else { DispatchQueue.main.async { [weak self] in self?.finish() } }
    }

    private func finish() {
        worker = nil
        window?.delegate = nil
        window?.orderOut(nil)
        window?.contentViewController = nil
        window?.contentView = nil
        window = nil
        surface?.dispose()
        surface = nil
        NSApplication.shared.mainMenu = nil
        if failed { exit(EXIT_FAILURE) }
        finished = true
        if awaitingReply { NSApplication.shared.reply(toApplicationShouldTerminate: true) }
        else { NSApplication.shared.terminate(nil) }
    }
}
