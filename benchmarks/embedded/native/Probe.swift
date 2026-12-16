import AppKit
import ForeignViewsModules
import ScreenCaptureKit

private struct Trial: Encodable {
    var ready = UInt64(0), msPerTick = 0.0
    var width = 0, height = 0, maxHz = 0
    var memoryMiB = 0.0
    var updateMs: [Double] = []
    var frameMs: [Double] = []
}

@MainActor private func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data(("Benchmark failed. " + reason + "\n").utf8))
    exit(1)
}

private func footprint() -> Double {
    var value = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: value) / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &value) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
    }
    return result == KERN_SUCCESS ? Double(value.phys_footprint) / 1_048_576 : 0
}

@MainActor final class PanelProbe: NSObject, NativeComponent {
    typealias Options = PanelProbeOptions
    let view = NSView(frame: NSRect(x: 0, y: 0, width: 320, height: 180))
    private let button = NSButton()
    private let events: PanelProbeEvents
    private var trial = Trial()
    private var count = -1
    private let offscreen = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_OFFSCREEN"] == "1"
    private var mounted: Bool {
        guard let window = button.window else { return false }
        if offscreen { return !window.isVisible && !NSApp.isActive && !window.isKeyWindow }
        return window.isVisible
    }
    private var pressed: UInt64 = 0
    private var frames: Frames?
    private var stream: SCStream?
    private var done = false
    private let observe = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_BENCH_FRAMES"] == "1"

    init(context: NativeContext) {
        events = PanelProbeEvents(context: context)
        super.init()
        var info = mach_timebase_info_data_t()
        mach_timebase_info(&info)
        trial.msPerTick = Double(info.numer) / Double(info.denom) / 1_000_000
        view.wantsLayer = true
        button.bezelStyle = .push
        button.frame = NSRect(x: 97, y: 71, width: 126, height: 38)
        button.target = self
        button.action = #selector(step)
        view.addSubview(button)
    }

    func update(_ options: Options) {
        guard options.count == count + 1, options.count <= 61 else { fail("Incorrect count") }
        count = options.count
        button.title = "Advance · \(count)"
        let red = NSColor(srgbRed: 0.96, green: 0.24, blue: 0.09, alpha: 1)
        let blue = NSColor(srgbRed: 0.06, green: 0.37, blue: 1, alpha: 1)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        view.layer?.backgroundColor = (count % 2 == 1 ? red : blue).cgColor
        CATransaction.commit()
        if count == 0 {
            Task { @MainActor [weak self] in await self?.waitForWindow() }
            return
        }
        guard pressed > 0, trial.updateMs.count == count - 1 else { fail("Unpaired update") }
        trial.updateMs.append(Double(mach_absolute_time() - pressed) * trial.msPerTick)
        if !observe { next() }
    }

    private func waitForWindow() async {
        let deadline = ContinuousClock.now + .seconds(6)
        while !mounted || view.visibleRect.width < 300 {
            if ContinuousClock.now > deadline { fail("No mounted panel") }
            try? await Task.sleep(for: .milliseconds(1))
        }
        guard let window = button.window, let screen = window.screen else { fail("Missing screen") }
        window.contentView?.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        trial.ready = mach_absolute_time()
        trial.maxHz = max(1, screen.maximumFramesPerSecond)
        trial.width = Int(view.bounds.width)
        trial.height = Int(view.bounds.height)
        let settled = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_BENCH_SETTLED"] == "1"
        try? await Task.sleep(for: .milliseconds(settled ? 1_000 : 150))
        trial.memoryMiB = footprint()
        if observe {
            let frames = Frames { [weak self] red, time in self?.frame(red, time) }
            self.frames = frames
            do { stream = try await frames.observe(window, hz: trial.maxHz) }
            catch { fail("Cannot observe own window. \(error)") }
        } else { next() }
    }

    @objc private func step() { events.onPress() }

    private var primed = false
    private func frame(_ red: Bool, _ time: UInt64) {
        guard !done, red == (count % 2 == 1) else { return }
        if count == 0 && !primed {
            primed = true
            next()
        } else if pressed > 0 && time >= pressed && trial.frameMs.count == count - 1 {
            trial.frameMs.append(Double(time - pressed) * trial.msPerTick)
            next()
        }
    }

    private func next() {
        pressed = 0
        // Allow previous commits to return to the renderer before the next
        // action. The pause is outside the sample. Timing includes sendAction.
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(9)) { [weak self] in
            guard let self, !self.done else { return }
            if self.count == 61 { return self.finish() }
            guard let action = self.button.action, self.mounted,
                  self.pressed == 0 else { fail("Detached control") }
            self.pressed = mach_absolute_time()
            if !self.button.sendAction(action, to: self.button.target) { fail("Lost button action") }
        }
    }

    private func finish() {
        guard let data = try? JSONEncoder().encode(trial) else { fail("Missing results") }
        done = true
        Task { @MainActor in
            if let stream { try? await stream.stopCapture() }
            stream = nil
            frames = nil
            events.onResult(String(decoding: data, as: UTF8.self))
        }
    }

    func dismantle() {
        done = true
        button.action = nil
        button.target = nil
        if let stream { Task { try? await stream.stopCapture() } }
        stream = nil
        frames = nil
    }
}
