import AppKit
import os

struct Commit: Encodable, Sendable {
    let at: UInt64
    var bytes, commands, nodes, properties: UInt32?
    var encodeMs, nativeMs: Double?
}

let commits = OSAllocatedUnfairLock(initialState: [Commit]())

private struct Trace: Decodable {
    let bytes, commands, nodes, properties: UInt32
    let encodeMs, nativeMs: Double
}

// The system runtime reports the existing per-commit JSON record. Timestamp
// it on the script queue before decoding or crossing to another thread.
@_cdecl("fv_commit_log")
public func recordLog(_ json: UnsafePointer<CChar>) {
    let at = mach_absolute_time()
    let data = Data(bytes: json, count: strlen(json))
    guard let t = try? JSONDecoder().decode(Trace.self, from: data) else { fail("Invalid commit log") }
    let entry = Commit(at: at, bytes: t.bytes, commands: t.commands, nodes: t.nodes,
                       properties: t.properties, encodeMs: t.encodeMs, nativeMs: t.nativeMs)
    commits.withLock { $0.append(entry) }
}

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

// Resolve controls once, outside the timed section. Use the controls' public
// in-process accessibility actions without changing system accessibility
// settings, injecting mouse events or moving the user's pointer.
@MainActor struct PulseControls {
    enum Action: String {
        case toggle = "Coral step 1", shift = "Shift", reset = "Reset", playback = "Play", tempo = "Tempo"
    }
    private let targets: [Action: AnyObject]

    init(in window: NSWindow) {
        guard let root = window.contentView else { fail("Missing content view") }
        var targets: [Action: AnyObject] = [:]
        var total = 0
        func collect(_ node: AnyObject, depth: Int) {
            total += 1
            guard total < 512, depth < 32 else { fail("Unexpected accessibility tree") }
            let label = node.accessibilityLabel?() ?? ""
            let title = node.accessibilityTitle?() ?? ""
            let role = node.accessibilityRole?()
            if role == .slider {
                targets[.tempo] = node
            } else if role == .button, let action = Action(rawValue: label.isEmpty ? title : label) {
                targets[action] = node
            }
            for child in node.accessibilityChildren?() ?? [] { collect(child as AnyObject, depth: depth+1) }
        }
        collect(root, depth: 0)
        guard targets.count == 5 else { fail("Missing controls among \(total) elements. Found \(targets.keys)") }
        self.targets = targets
    }

    func perform(_ action: Action) -> UInt64 {
        guard let target = targets[action] else { fail("No target for \(action)") }
        let at = mach_absolute_time()
        if action == .tempo {
            target.setAccessibilityValue?(NSNumber(value: 120))
        } else if target.accessibilityPerformPress?() != true {
            fail("Failed to press \(action.rawValue)")
        }
        return at
    }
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
