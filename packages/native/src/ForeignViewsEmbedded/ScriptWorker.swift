import Foundation
import JavaScriptCore
import func ForeignViewsNative.onMain

/// Serial ownership is intentional. JSContext, JSValue, and the timer table
/// never leave this queue. The main actor never waits on the worker.
final class ScriptWorker: @unchecked Sendable {
    private let queue = DispatchQueue(label: "org.foreign-views.panel", qos: .userInitiated)
    typealias Accept = @MainActor @Sendable (Data) -> String
    typealias Output = @MainActor @Sendable (String) -> Void
    struct WindowHooks: Sendable {
        let open: @MainActor @Sendable (String) -> String
        let close: @MainActor @Sendable () -> Void
        let trace: (@Sendable (String) -> Void)?
    }
    private let window: WindowHooks?
    private var opened = false
    private let accept: Accept
    private let output, failure: Output
    private var context: JSContext?
    private var panel: JSValue?
    private var timers: [Int32: DispatchSourceTimer] = [:]
    private var stopped = false
    private var failed = false

    init(window: WindowHooks? = nil, accept: @escaping Accept, output: @escaping Output,
         failure: @escaping Output) {
        self.window = window
        self.accept = accept
        self.output = output
        self.failure = failure
    }

    func start(url: URL, version: UInt32, capabilities: String, input: String) {
        queue.async { [self] in
            autoreleasepool {
                do {
                    try load(url, version: version, capabilities: capabilities)
                    if window == nil { call("update", [input]) }
                } catch { fail(error.localizedDescription) }
            }
        }
    }

    func update(_ input: String) {
        queue.async { [self] in call("update", [input]) }
    }

    func event(id: UInt32, kind: UInt32, first: Double, second: Double, text: String) {
        queue.async { [self] in call("event", [id, kind, first, second, text]) }
    }

    func close(after: (@MainActor @Sendable () -> Void)? = nil) {
        queue.async { [self] in
            defer { if let after { deliver(after) } }
            guard !stopped else { return }
            // Swift-owned panels have already lost their surface. A standalone
            // app keeps the native tree alive until the final unmount commits.
            if window == nil { stopped = true }
            panel?.invokeMethod("dispose", withArguments: [])
            stopped = true
            for timer in timers.values { timer.cancel() }
            timers.removeAll()
            panel = nil
            context?.exceptionHandler = nil
            context = nil
        }
    }

    private func call(_ method: String, _ arguments: [Any]) {
        dispatchPrecondition(condition: .onQueue(queue))
        guard !stopped, !failed else { return }
        autoreleasepool { _ = panel?.invokeMethod(method, withArguments: arguments) }
    }

    // Keep window callbacks in the same order as submit(), even if a
    // main-queue closure has started AppKit's modal termination loop.
    // Swift-owned panels still deliver their messages asynchronously.
    private func deliver(_ action: @escaping @MainActor @Sendable () -> Void) {
        if window != nil { onMain(action) }
        else { DispatchQueue.main.async(execute: action) }
    }

    private func fail(_ message: String) {
        guard !failed, !stopped else { return }
        failed = true
        let description = String(message.prefix(4096))
        deliver { [failure] in failure(description) }
    }

    private func schedule(_ id: Int32, milliseconds: Double, repeats: Bool) -> Bool {
        guard !stopped, !failed, id > 0, timers[id] == nil, timers.count < 2048,
              milliseconds.isFinite, (0...2_147_483_647).contains(milliseconds) else { return false }
        let timer = DispatchSource.makeTimerSource(queue: queue)
        let delay = DispatchTimeInterval.milliseconds(max(1, Int(milliseconds)))
        timer.schedule(deadline: .now() + delay, repeating: repeats ? delay : .never)
        timer.setEventHandler { [weak self] in
            guard let self, self.timers[id] != nil else { return }
            if !repeats { self.timers.removeValue(forKey: id)?.cancel() }
            self.call("fire", [id])
        }
        timers[id] = timer
        timer.resume()
        return true
    }

    /// Read all bounds before borrowing the pointer. JavaScriptCore can move
    /// the buffer on the next API call. Copy only the occupied subarray.
    private func submit(_ packet: JSValue) -> String {
        guard !stopped, !failed else { return "The panel is closed" }
        guard let context = context?.jsGlobalContextRef, let view = packet.jsValueRef,
              JSValueGetTypedArrayType(context, view, nil) == kJSTypedArrayTypeUint8Array,
              let buffer = JSObjectGetTypedArrayBuffer(context, view, nil)
        else { return "Expected a Uint8Array commit" }
        let length = JSObjectGetTypedArrayByteLength(context, view, nil)
        let offset = JSObjectGetTypedArrayByteOffset(context, view, nil)
        let capacity = JSObjectGetArrayBufferByteLength(context, buffer, nil)
        guard (8...64*1024*1024).contains(length), offset >= 0, offset <= capacity, length <= capacity - offset,
              let bytes = JSObjectGetArrayBufferBytesPtr(context, buffer, nil)
        else { return "Invalid embedded buffer range" }
        let value = Data(bytes: bytes.advanced(by: offset), count: length)
        // HostTree retains its last committed state until Swift accepts this batch.
        if window != nil { return onMain { [accept] in accept(value) } }
        return DispatchQueue.main.sync { [accept] in accept(value) }
    }

    private func load(_ url: URL, version: UInt32, capabilities: String) throws {
        guard !stopped, context == nil, url.isFileURL, url.pathExtension == "js"
        else { throw ForeignViewError("Expected one local .js program") }
        let info = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        guard info.isRegularFile == true, let size = info.fileSize, (1...16*1024*1024).contains(size)
        else { throw ForeignViewError("Expected a script up to 16 MiB") }
        let source = try String(contentsOf: url, encoding: .utf8)
        guard let js = JSContext(), let host = JSValue(newObjectIn: js)
        else { throw ForeignViewError("Could not create a JavaScript context") }
        context = js
        js.name = url.lastPathComponent
        installHost(host, in: js, version: version, capabilities: capabilities)
        js.evaluateScript(source, withSourceURL: url)
        guard let value = js.objectForKeyedSubscript("__foreignPanel"), value.isObject, !failed
        else {
            throw ForeignViewError(window == nil ? "Missing embedded view. Call embed() once at the top level."
                : "Call runApp or open a window synchronously at the entry point.")
        }
        if window != nil && !opened { throw ForeignViewError("The script did not open a window.") }
        panel = value
    }

    /// Install before evaluating any scripts, on the queue that owns the context.
    /// The context can retain these callbacks longer than the worker that installed them.
    func installHost(_ host: JSValue, in js: JSContext, version: UInt32, capabilities: String) {
        js.exceptionHandler = { [weak self] _, exception in
            self?.fail(exception?.toString() ?? "Unknown script error")
        }
        func set(_ name: String, _ value: Any) { host.setObject(value, forKeyedSubscript: name as NSString) }
        set("protocol", 1)
        set("schema", version)
        set("capabilities", capabilities)
        let now: @convention(block) () -> Double = { Double(DispatchTime.now().uptimeNanoseconds) / 1e6 }
        let submit: @convention(block) (JSValue) -> String = { [weak self] bytes in
            self?.submit(bytes) ?? "The panel is closed"
        }
        let send: @convention(block) (String) -> Void = { [weak self] json in
            guard let self, !self.stopped, !self.failed else { return }
            guard json.utf8.count <= 4 * 1024 * 1024 else { return self.fail("Panel message exceeds 4 MiB") }
            self.deliver { [output = self.output] in output(json) }
        }
        let fail: @convention(block) (String) -> Void = { [weak self] in self?.fail($0) }
        let timer: @convention(block) (Int32, Double, Bool) -> Bool = { [weak self] in
            self?.schedule($0, milliseconds: $1, repeats: $2) ?? false
        }
        let clear: @convention(block) (Int32) -> Void = { [weak self] id in self?.timers.removeValue(forKey: id)?.cancel() }
        let log: @convention(block) (String) -> Void = { text in
            FileHandle.standardError.write(Data((String(text.prefix(4096)) + "\n").utf8))
        }
        let uuid: @convention(block) () -> String = { UUID().uuidString.lowercased() }
        set("uuid", uuid)
        if let window {
            let open: @convention(block) (String) -> String = { [weak self] json in
                guard let self, !self.stopped, !self.failed, !self.opened,
                      json.utf8.count <= 4 * 1024 * 1024 else { return "Expected a single window under 4 MiB" }
                let problem = onMain { window.open(json) }
                self.opened = problem.isEmpty
                return problem
            }
            let close: @convention(block) () -> Void = {
                onMain(window.close)
            }
            set("open", open)
            set("close", close)
            if let receive = window.trace {
                let trace: @convention(block) (String) -> Void = { receive(String($0.prefix(4096))) }
                set("trace", trace)
            }
        }
        set("now", now)
        set("submit", submit)
        set("send", send)
        set("fail", fail)
        set("timer", timer)
        set("clear", clear)
        set("log", log)
        js.setObject(host, forKeyedSubscript: "__foreignHost" as NSString)
    }
}
