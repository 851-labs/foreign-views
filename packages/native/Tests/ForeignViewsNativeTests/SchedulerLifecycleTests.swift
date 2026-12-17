import AppKit
import Darwin
import Testing
@testable import ForeignViewsNative

@Test @MainActor func schedulerLifecycleRollsBackBothEndsWhenSetupFails() throws {
    let queue = Scheduler()
    _ = queue.start(worker: false) { _,_,_,_,_,_ in }
    defer { queue.stop() }
    // Keep one end alive in each trial. EOF proves its peer was closed,
    // without looking up descriptor numbers that another test might reuse.
    for keep in [1, 2] {
        var count = 0, peer: Int32 = -1
        let result = queue.connect(running: true) { fd in
            count += 1
            if count == keep { peer = dup(fd) }
            return count < 2
        }
        #expect(result == -1)
        try #require(peer >= 0)
        defer { close(peer) }
        var byte: UInt8 = 0
        #expect(recv(peer, &byte, 1, MSG_DONTWAIT) == 0)
    }
    let reader = queue.connect(running: true)
    try #require(reader >= 0)
    defer { close(reader) }
    #expect(fcntl(reader, F_GETFD) & FD_CLOEXEC != 0)
}

@Test @MainActor func schedulerLifecycleRetriesInterruptedWakeAndRecoversFromBackpressure() throws {
    let queue = Scheduler()
    _ = queue.start(worker: true) { _,_,_,_,_,_ in }
    defer { queue.stop() }
    // Darwin stream writes can block on a partial frame. Set both
    // descriptors nonblocking before deliberately saturating the socket.
    let reader = queue.connect(running: true) { fd in fcntl(fd, F_SETFL, O_NONBLOCK) == 0 }
    try #require(reader >= 0)
    defer { close(reader) }
    var writes = 0
    queue.wake { fd in
        writes += 1
        if writes == 1 { return EINTR }
        var byte: UInt8 = 1
        return send(fd, &byte, 1, MSG_DONTWAIT | MSG_NOSIGNAL) < 0 ? errno : 0
    }
    var byte: UInt8 = 0
    #expect(writes == 2)
    #expect(recv(reader, &byte, 1, MSG_DONTWAIT) == 1 && byte == 1)
    _ = queue.take(running: true)

    var error: Int32 = 0
    var written = 0
    queue.wake { fd in
        var bytes = [UInt8](repeating: 1, count: 4096)
        while written < 8 * 1024 * 1024 {
            let count = send(fd, &bytes, 4096, MSG_DONTWAIT | MSG_NOSIGNAL)
            if count <= 0 { error = errno; break }
            written += count
        }
        return error
    }
    #expect(error == EAGAIN)
    var buffer = [UInt8](repeating: 0, count: 4096)
    var received = 0
    while true {
        let count = recv(reader, &buffer, 4096, MSG_DONTWAIT)
        if count <= 0 { break }
        received += count
    }
    #expect(received > 0 && received == written)
    queue.wake()
    #expect(recv(reader, &byte, 1, MSG_DONTWAIT) == -1)
    _ = queue.take(running: true)
    queue.wake()
    #expect(recv(reader, &byte, 1, MSG_DONTWAIT) == 1)
}

@Test @MainActor func schedulerLifecycleReconnectsAfterPeerClosesWithoutLosingEvents() throws {
    let queue = Scheduler()
    let emit = queue.start(worker: true) { _,_,_,_,_,_ in }
    defer { queue.stop() }
    let reader = queue.connect(running: true)
    try #require(reader >= 0)
    #expect(close(reader) == 0)
    emit(17, 8, 3, 1, nil, 0)
    let replacement = queue.connect(running: true)
    try #require(replacement >= 0)
    defer { close(replacement) }
    var byte: UInt8 = 0
    #expect(recv(replacement, &byte, 1, MSG_DONTWAIT) == 1)
    #expect(queue.take(running: true).events.map(\.id) == [17])
}

@Test func schedulerLifecycleWaitsForEventsTimersAndWorkerYield() async throws {
    try await inIsolatedApplication("schedulerLifecycleWaitsForEventsTimersAndWorkerYield") {
        let app = NSApplication.shared
        try #require(app.activationPolicy() == .prohibited && !app.isActive)
        let queue = Scheduler()
        _ = queue.start(worker: false) { _,_,_,_,_,_ in }
        try #require(queue.wait(milliseconds: 1, launched: false) == 1)
        let event = try #require(NSEvent.otherEvent(with: .applicationDefined, location: .zero,
            modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: 0,
            context: nil, subtype: 100, data1: 1, data2: 2))
        app.postEvent(event, atStart: true)
        try #require(queue.wait(milliseconds: 0, launched: true) == 1)
        let pending = app.nextEvent(matching: .applicationDefined, until: .distantPast, inMode: .default, dequeue: true)
        try #require(pending !== event)

        let timer = Timer.scheduledTimer(withTimeInterval: 0.01, repeats: false) { _ in
            MainActor.assumeIsolated { queue.stop() }
        }
        defer { timer.invalidate() }
        try #require(queue.wait(milliseconds: 150, launched: true) == 0)
        try #require(queue.wait(milliseconds: 0, launched: true) == 0)
        _ = queue.start(worker: true) { _,_,_,_,_,_ in }
        let started = ContinuousClock.now
        try #require(queue.wait(milliseconds: 10, launched: true) == 1)
        try #require(ContinuousClock.now - started >= .milliseconds(8))
        try #require(!app.isRunning && !app.isActive)
        queue.stop()
    }
}

@Test func schedulerLifecycleReturnsTheMainThreadResultToTheWorker() async {
    let onCorrectThreads = await withCheckedContinuation { continuation in
        DispatchQueue.global().async {
            let worker = !Thread.isMainThread
            let main = onMain { Thread.isMainThread }
            continuation.resume(returning: worker && main)
        }
    }
    #expect(onCorrectThreads)
}
