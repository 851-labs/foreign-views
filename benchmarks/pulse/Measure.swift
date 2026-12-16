import AppKit
import ScreenCaptureKit

private struct Edit: Encodable {
    let start: UInt64
    let write: Commit
    let mainMs: Double
    let intervalMs: Double
    let motionAt, matchedAt: UInt64?
    let samples: Int
    let pattern: Pattern
}

private struct Step: Encodable {
    let step: Int
    let at: UInt64
}
private struct Playback: Encodable {
    let play, pause: UInt64
    let writes: [Commit]
    let observed: [Step]
    let playing, idle: Usage
}
private struct Trial: Encodable {
    let info: WindowInfo
    let reduceMotion: Bool
    let mount: Commit
    let toggles, shifts, setup: [Edit]
    let playback: Playback
    let frames, incomplete, rejected: Int
}

private let opening = Pattern()

@MainActor private final class Driver {
    let window: NSWindow
    let frames: Frames?
    lazy var controls = PulseControls(in: window)
    var pattern = opening
    let smoke: Bool
    init(_ window: NSWindow, observe: Bool, smoke: Bool) {
        self.window = window
        self.frames = observe ? Frames() : nil
        self.smoke = smoke
    }

    func ready() async throws {
        for _ in 0..<150 {
            if let sample = frames?.last, sample.step == 0, sample.matches(opening), !sample.tempo120 { return }
            if frames == nil && commits.withLock({ $0.count == 1 }) { return }
            try await Task.sleep(for: .milliseconds(12))
        }
        fail("No complete initial score. Last sample \(String(describing: frames?.last))")
    }

    func edit(_ action: PulseControls.Action, _ next: Pattern) async throws -> Edit {
        let tempo = action == .tempo
        let index = frames?.count ?? 0
        let before = commits.withLock { $0.count }
        let cpu = mainCPU()
        let start = controls.perform(action)
        // Leave room for the 100 ms snappy pad and 130 ms level meter.
        // The separate tempo setup also waits for the system slider's
        // thumb animation. Only pad and shift intervals enter the summary.
        try await Task.sleep(for: .milliseconds(tempo ? 550 : 190))
        let mainMs = mainCPU() - cpu
        let elapsed = Double(mach_absolute_time() - start) * msPerTick
        let writes = commits.withLock { Array($0[before...]) }
        guard writes.count == 1, let write = writes.first, write.at > start else {
            fail("Expected one update at #\(before) key=\(window.isKeyWindow) front=\(NSApp.isActive) after \(action), got \(writes)")
        }
        let samples = frames?.since(index, start) ?? []
        var motion, matched: UInt64?
        if frames != nil {
            guard let end = samples.last, end.step == 0, end.matches(next), end.tempo120 == tempo,
                  let visible = samples.first(where: { $0.step == 0 && $0.matches(next) && $0.tempo120 == tempo }) else {
                fail("Score or slider mismatch at #\(before) \(action) for \(next), frames=\(samples.count), tempo matches=\(samples.filter { $0.tempo120 }.count). Last sample \(String(describing: samples.last))")
            }
            matched = visible.time
            if tempo { motion = matched }
            else {
                guard let change = samples.first(where: { $0.moving(from: pattern, to: next) }) else {
                    fail("No changed frame")
                }
                motion = change.time
            }
        }
        pattern = next
        return Edit(start: start, write: write, mainMs: mainMs, intervalMs: elapsed,
                    motionAt: motion, matchedAt: matched, samples: samples.count, pattern: next)
    }

    func playback() async throws -> Playback {
        let index = frames?.count ?? 0
        let before = commits.withLock { $0.count }
        let cpu = Work()
        let play = controls.perform(.playback)
        try await Task.sleep(for: .milliseconds((smoke ? 8 : 48)*125 + 65))
        let playing = Usage(since: cpu)
        let pause = controls.perform(.playback)
        try await Task.sleep(for: .milliseconds(340))
        let writes = commits.withLock { Array($0[before...]) }
        guard writes.count >= 3, writes[0].at >= play, writes.last!.at >= pause,
              writes[writes.count-2].at < pause else { fail("Missing play or pause") }
        let ticks = writes.count-2
        var observed: [Step] = []
        if let frames {
            var current = 0
            for value in frames.since(index, play) {
                guard value.matches(opening), value.tempo120 else { fail("Pattern changed during playback") }
                if value.step != current {
                    current = value.step
                    observed.append(Step(step:current,at:value.time))
                }
            }
            guard current == ticks % 16 else { fail("Wrong final step \(current) after \(ticks) updates") }
        }
        let idleStart = Work()
        try await Task.sleep(for: .seconds(1))
        let idle = Usage(since: idleStart)
        guard commits.withLock({ $0.count == before + writes.count }) else { fail("Updates after pause") }
        return Playback(play:play,pause:pause,writes:writes,observed:observed,playing:playing,idle:idle)
    }

    func run(_ info: WindowInfo) async throws -> Never {
        guard info.width == 826, info.height == 446 else { fail("Wrong Pulse window size") }
        try await Task.sleep(for: .milliseconds(550))
        let stream = try await frames?.start(window, info.maxHz)
        try await ready()
        guard let mount = commits.withLock({ $0.count == 1 ? $0.first : nil }) else { fail("Wrong mount count") }
        _ = controls
        var toggles: [Edit] = [], shifts: [Edit] = [], setup: [Edit] = []
        let count = smoke ? 3 : 101
        for _ in 0..<count {
            var next = pattern
            next.rows[0] ^= 1
            toggles.append(try await edit(.toggle,next))
        }
        setup.append(try await edit(.reset,opening))
        for _ in 0..<count {
            var next = pattern
            next.shift()
            shifts.append(try await edit(.shift,next))
        }
        setup.append(try await edit(.reset,opening))
        setup.append(try await edit(.tempo,opening))
        let playback = try await playback()
        try await stream?.stopCapture()
        guard window.isVisible && window.backingScaleFactor == info.scale else { fail("Window changed") }
        send(Trial(info:info,reduceMotion:NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,mount:mount,
                   toggles:toggles,shifts:shifts,setup:setup,playback:playback,
                   frames:frames?.count ?? 0,incomplete:frames?.incomplete ?? 0,rejected:frames?.rejected ?? 0))
    }
}

@MainActor func measure(_ window: NSWindow, _ info: WindowInfo) async throws {
    let mode = ProcessInfo.processInfo.environment["FV_BENCH_MODE"] ?? ""
    let driver = Driver(window, observe:mode.hasPrefix("frames"),smoke:mode.hasSuffix("smoke"))
    try await driver.run(info)
}
