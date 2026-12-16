import Darwin
import Foundation
import Testing
@testable import ForeignViewsNative

@MainActor private var delivered: [UInt32] = []

@Test @MainActor func schedulerOwnsInputAndCoalescesWakeups() throws {
    let queue = Scheduler.shared
    delivered.removeAll()
    let emit = queue.start(worker: true) { id, _, _, _, _, _ in
        MainActor.assumeIsolated { delivered.append(id) }
    }
    defer { queue.stop() }

    // A native control can emit while the view mounts, before Bun connects.
    var text = Array("Joël\0🌊".utf8)
    text.withUnsafeBytes { emit(1, 2, 3, 4, $0.baseAddress, UInt32($0.count)) }
    text[0] = 0
    let fd = queue.connect(running: true)
    try #require(fd >= 0)
    defer { close(fd) }
    var bytes = [UInt8](repeating: 0, count: 8)
    emit(2, 3, 4, 5, nil, 0)
    #expect(recv(fd, &bytes, 8, MSG_DONTWAIT) == 1)
    #expect(recv(fd, &bytes, 8, MSG_DONTWAIT) == -1)
    #expect(delivered.isEmpty)

    let batch = queue.take(running: true)
    #expect(batch.events.map(\.id) == [1, 2])
    #expect(String(decoding: try #require(batch.events.first).text, as: UTF8.self) == "Joël\0🌊")
    emit(3, 4, 5, 6, nil, 0)
    #expect(recv(fd, &bytes, 8, MSG_DONTWAIT) == 1)
    #expect(batch.deliver() == 1)
    #expect(delivered == [1, 2])
    #expect(queue.take(running: false).deliver() == 0)
    #expect(delivered == [1, 2])
    queue.stop()
    #expect(recv(fd, &bytes, 8, MSG_DONTWAIT) == 0)
}

@Test @MainActor func schedulerPreservesCloseBeforeConnection() throws {
    let queue = Scheduler.shared
    _ = queue.start(worker: true) { _, _, _, _, _, _ in }
    defer { queue.stop() }
    let fd = queue.connect(running: false)
    try #require(fd >= 0)
    defer { close(fd) }
    var byte: UInt8 = 0
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 1)
    #expect(queue.take(running: false).deliver() == 0)
}
