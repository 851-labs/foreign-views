import AppKit
import Darwin

private let mainModes = [RunLoop.Mode.common.rawValue, RunLoop.Mode.modalPanel.rawValue]

// A normal main-queue sync cannot drain when AppKit enters its modal
// termination loop from a main-queue handler. Run on the same thread in
// either mode. The caller owns its buffers until waitUntilDone returns.
private final class MainCall<T: Sendable>: NSObject {
    private let body: @MainActor () -> T
    private var value: T?
    init(_ body: @escaping @MainActor () -> T) { self.body = body }
    @MainActor @objc private func run() { value = body() }

    func invoke() -> T {
        performSelector(onMainThread: #selector(run), with: nil, waitUntilDone: true,
                        modes: mainModes)
        return value!
    }
}

package func onMain<T: Sendable>(_ body: @escaping @MainActor () -> T) -> T {
    if Thread.isMainThread { return MainActor.assumeIsolated(body) }
    return MainCall(body).invoke()
}

struct PendingInput: Sendable {
    let id, kind: UInt32
    let first, second: Double
    let text: Data
}

struct EventBatch: Sendable {
    let events: [PendingInput]
    let callback: EventSink?
    let running: Bool

    // Only the thread that registered the FFI callback may invoke it.
    func deliver() -> Int32 {
        guard running, let callback else { return 0 }
        for event in events {
            event.text.withUnsafeBytes { bytes in
                callback(event.id, event.kind, event.first, event.second,
                         bytes.baseAddress, UInt32(bytes.count))
            }
        }
        return 1
    }
}

@MainActor final class Scheduler {
    static let shared = Scheduler()

    private var callback: EventSink?
    private var pending: [PendingInput] = []
    private var writer: Int32 = -1
    private var signalled = false
    private var finished = false
    private var hasWorker = false

    func start(worker: Bool, _ sink: @escaping EventSink) -> ElementSink {
        hasWorker = worker
        finished = false
        callback = sink
        // SwiftUI borrows the string bytes only for the call. Make a copy
        // before returning to SwiftUI, including embedded nulls.
        return { [weak self] id, kind, first, second, ptr, count in
            guard let self, callback != nil else { return }
            let text = ptr.map { Data(bytes: $0, count: Int(count)) } ?? Data()
            pending.append(PendingInput(id: id, kind: kind, first: first, second: second, text: text))
            wake()
        }
    }

    // Bun owns the read end. Only a wake byte crosses the socket. The event
    // payloads stay in memory and are taken as a batch in a single ui_step.
    func connect(running: Bool, configure: (Int32) -> Bool = { fcntl($0, F_SETFD, FD_CLOEXEC) != -1 }) -> Int32 {
        guard callback != nil, writer == -1 else { return -1 }
        var fds: [Int32] = [-1, -1]
        guard socketpair(AF_UNIX, SOCK_STREAM, 0, &fds) == 0 else { return -1 }
        for fd in fds {
            guard configure(fd) else {
                close(fds[0])
                close(fds[1])
                return -1
            }
        }
        writer = fds[1]
        if !running || !pending.isEmpty { wake() }
        return fds[0]
    }

    // Return the error immediately, before another syscall can change errno.
    private nonisolated static func sendWakeByte(_ fd: Int32) -> Int32 {
        var byte: UInt8 = 1
        return send(fd, &byte, 1, MSG_DONTWAIT | MSG_NOSIGNAL) < 0 ? errno : 0
    }

    func wake(using signal: (Int32) -> Int32 = Scheduler.sendWakeByte) {
        guard writer != -1, !signalled else { return }
        var result: Int32
        repeat {
            result = signal(writer)
        } while result == EINTR
        if result == 0 || result == EAGAIN {
            // A full socket is already readable.
            signalled = true
        } else {
            // EOF lets the reader terminate even on an unexpected error.
            close(writer)
            writer = -1
        }
    }

    func take(running: Bool) -> EventBatch {
        let result = EventBatch(events: pending, callback: callback, running: running)
        pending = []
        signalled = false
        return result
    }

    func stop() {
        callback = nil
        pending = []
        signalled = false
        if writer != -1 { close(writer) }
        writer = -1
        finished = true
    }

    func wait(milliseconds: UInt32, launched: Bool) -> Int32 {
        guard !finished else { return 0 }
        let seconds = TimeInterval(min(milliseconds, 500)) / 1000
        if !launched {
            // Run the worker's first selector even before ui_open.
            CFRunLoopRunInMode(.defaultMode, seconds, true)
        } else if hasWorker && seconds > 0 {
            runAppKit(for: seconds)
        } else {
            // In a direct main-thread window Bun also owns UI callbacks.
            // Yield on the first batch of input so it can deliver them.
            let app = NSApplication.shared
            // nextEvent services run-loop sources, timers, display links and
            // the main queue while asleep. Input ends the wait immediately.
            let deadline = Date(timeIntervalSinceNow: seconds)
            for i in 0..<64 {
                let event = app.nextEvent(matching: .any, until: i == 0 ? deadline : .distantPast,
                                          inMode: .default, dequeue: true)
                // ui_close can run on the main queue while nextEvent waits.
                if finished { return 0 }
                guard let event else { break }
                app.sendEvent(event)
            }
            app.updateWindows()
        }
        return finished ? 0 : 1
    }

    // Let AppKit drive animated layout and display. Return often enough
    // for the Bun launcher to service process signals and worker exits.
    // The default-mode timer stays out of tracking and modal event loops.
    private func runAppKit(for seconds: TimeInterval) {
        let timer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: true) { _ in
            MainActor.assumeIsolated {
                let app = NSApplication.shared
                guard app.modalWindow == nil else { return }
                // stop() only takes effect after an event is dispatched.
                // A windowless application event also wakes an idle app.
                guard let wake = NSEvent.otherEvent(with: .applicationDefined, location: .zero,
                    modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: 0,
                    context: nil, subtype: 0, data1: 0, data2: 0) else { return }
                app.stop(nil)
                app.postEvent(wake, atStart: true)
            }
        }
        defer { timer.invalidate() }
        NSApplication.shared.run()
    }
}
