import AppKit
import os

struct Commit: Encodable, Sendable {
    let at: UInt64
    var bytes, commands, nodes, properties: UInt32?
    var encodeMs, nativeMs: Double?
}

let commits = OSAllocatedUnfairLock(initialState: [Commit]())

@_cdecl("fv_commit")
public func recordCommit(_ bytes: UInt32, _ commands: UInt32, _ nodes: UInt32, _ properties: UInt32,
                         _ encodeMs: Double, _ nativeMs: Double) {
    let entry = Commit(at: mach_absolute_time(), bytes: bytes, commands: commands,
        nodes: nodes, properties: properties, encodeMs: encodeMs, nativeMs: nativeMs)
    commits.withLock { $0.append(entry) }
}

@_cdecl("fv_state")
public func recordWrite() {
    let entry = Commit(at: mach_absolute_time())
    commits.withLock { $0.append(entry) }
}

@MainActor func click(_ window: NSWindow, _ x: CGFloat, _ y: CGFloat) -> UInt64 {
    let whereInWindow = NSPoint(x: x, y: window.frame.height - y)
    let time = ProcessInfo.processInfo.systemUptime
    func mouse(_ kind: NSEvent.EventType) -> NSEvent {
        NSEvent.mouseEvent(with: kind, location: whereInWindow, modifierFlags: [], timestamp: time,
            windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!
    }
    let down = mouse(.leftMouseDown), up = mouse(.leftMouseUp)
    // A tracking loop may wait inside mouseDown for mouseUp. This queue
    // is local to the benchmark process. Never synthesize system input.
    let at = mach_absolute_time()
    NSApp.postEvent(up, atStart: true)
    window.sendEvent(down)
    return at
}

@MainActor func mainCPU() -> Double {
    var info = thread_basic_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: info) / MemoryLayout<integer_t>.size)
    let status = withUnsafeMutablePointer(to: &info) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            thread_info(pthread_mach_thread_np(pthread_self()), thread_flavor_t(THREAD_BASIC_INFO), $0, &count)
        }
    }
    guard status == KERN_SUCCESS else { fail("No main thread sample") }
    return Double(info.user_time.seconds + info.system_time.seconds) * 1000 +
           Double(info.user_time.microseconds + info.system_time.microseconds) / 1000
}
