import AppKit

// Benchmark-only dylib, identical in each participant. No hooks in the SDK.
func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data(("Window benchmark failed. " + reason + "\n").utf8))
    exit(1)
}

func send(_ value: some Encodable) -> Never {
    do {
        let output = try JSONEncoder().encode(value)
        FileHandle.standardOutput.write(output)
        exit(0)
    } catch { fail(String(describing: error)) }
}

let msPerTick: Double = {
    var info = mach_timebase_info_data_t()
    mach_timebase_info(&info)
    return Double(info.numer) / Double(info.denom) / 1_000_000
}()

func physicalMiB() -> Double {
    var value = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: value) / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &value) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
    }
    guard result == KERN_SUCCESS, value.phys_footprint > 0 else { fail("No physical footprint") }
    return Double(value.phys_footprint) / 1_048_576
}

struct Work {
    let at: UInt64
    let cpu: Double
    init() {
        at = mach_absolute_time()
        var info = rusage()
        guard getrusage(RUSAGE_SELF, &info) == 0 else { fail("No CPU sample") }
        cpu = Double(info.ru_utime.tv_sec + info.ru_stime.tv_sec) * 1000
            + Double(info.ru_utime.tv_usec + info.ru_stime.tv_usec) / 1000
    }
}

struct Usage: Encodable {
    let wallMs, processMs, processPercent: Double
    init(since start: Work) {
        let end = Work()
        wallMs = Double(end.at - start.at) * msPerTick
        processMs = end.cpu - start.cpu
        processPercent = 100 * processMs / wallMs
    }
}

struct WindowInfo: Encodable {
    let keyAt: UInt64
    let tickMs: Double
    let width, height, maxHz: Int
    let scale: CGFloat
    @MainActor init(_ window: NSWindow, _ time: UInt64) {
        guard let screen = window.screen, let view = window.contentView else { fail("No display") }
        keyAt = time
        tickMs = msPerTick
        width = Int(view.bounds.width)
        height = Int(view.bounds.height)
        scale = window.backingScaleFactor
        maxHz = screen.maximumFramesPerSecond
    }
}

@MainActor private final class WindowProbe: NSObject {
    static let shared = WindowProbe()

    func start() {
        NotificationCenter.default.addObserver(self, selector: #selector(ready),
            name: NSWindow.didBecomeKeyNotification, object: nil)
    }

    @objc private func ready(_ note: Notification) {
        let key = mach_absolute_time()
        guard let window = note.object as? NSWindow, window.title == "Window Benchmark" else { return }
        NotificationCenter.default.removeObserver(self)
        let info = WindowInfo(window, key)
        Task { @MainActor in
            do { try await measure(window, info) }
            catch { fail(String(describing: error)) }
        }
    }
}

@_cdecl("fv_observe_window")
public func observeWindow() {
    MainActor.assumeIsolated { WindowProbe.shared.start() }
}
