import AppKit
import Darwin

// Calls from a Bun worker borrow JS buffers until this synchronous operation
// returns. Never call JavaScript from inside the main-queue block.
func onMain<T: Sendable>(_ body: @MainActor () -> T) -> T {
    if Thread.isMainThread { return MainActor.assumeIsolated(body) }
    return DispatchQueue.main.sync(execute: body)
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
    private init() {}

    private var callback: EventSink?
    private var pending: [PendingInput] = []
    private var writer: Int32 = -1
    private var signalled = false
    private var finished = false

    func start(_ sink: @escaping EventSink) -> EventSink {
        finished = false
        callback = sink
        // SwiftUI borrows the string bytes only for the call. Make a copy
        // before returning to SwiftUI, including embedded nulls.
        return { id, kind, first, second, ptr, count in
            let text = ptr.map { Data(bytes: $0, count: Int(count)) } ?? Data()
            MainActor.assumeIsolated {
                let queue = Scheduler.shared
                guard queue.callback != nil else { return }
                queue.pending.append(PendingInput(id: id, kind: kind, first: first, second: second, text: text))
                queue.wake()
            }
        }
    }

    // Bun owns the read end. Only a wake byte crosses the socket. The event
    // payloads stay in memory and are taken as a batch in a single ui_step.
    func connect(running: Bool) -> Int32 {
        guard callback != nil, writer == -1 else { return -1 }
        var fds: [Int32] = [-1, -1]
        guard socketpair(AF_UNIX, SOCK_STREAM, 0, &fds) == 0 else { return -1 }
        for fd in fds {
            guard fcntl(fd, F_SETFD, FD_CLOEXEC) != -1 else {
                close(fds[0])
                close(fds[1])
                return -1
            }
        }
        writer = fds[1]
        if !running || !pending.isEmpty { wake() }
        return fds[0]
    }

    func wake() {
        guard writer != -1, !signalled else { return }
        var byte: UInt8 = 1
        while send(writer, &byte, 1, MSG_DONTWAIT | MSG_NOSIGNAL) < 0 {
            if errno == EINTR { continue }
            if errno != EAGAIN {
                // EOF lets the reader terminate even on an unexpected error.
                close(writer)
                writer = -1
                return
            }
            break // A full socket is already readable.
        }
        signalled = true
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
            // Before ui_open, service the worker's first DispatchQueue.main.sync.
            CFRunLoopRunInMode(.defaultMode, seconds, true)
        } else {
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
}
