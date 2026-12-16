import AppKit
import ForeignViewsModules
import QuartzCore
import ScreenCaptureKit

struct Observations: Encodable {
    var firstContentMs = 0.0
    var keyMs: [Double] = []
    var scrollTargets: [Double] = []
    var changedFrames: [Double] = []
    var maximumHz = 0
}

@MainActor final class FrameObserver: NSObject, NativeComponent {
    typealias Options = FrameObserverOptions
    let status = NSTextField(labelWithString: "Waiting for the empty window")
    var view: NSView { status }
    private let events: FrameObserverEvents
    private weak var table: NSTableView?
    private var link: CADisplayLink?
    private var stream: SCStream?
    private var output: WindowFrames?
    private var trial = Observations()
    private var timebase = mach_timebase_info_data_t()
    private var start: UInt64 = 0
    private var lastHash: UInt64?
    private var expected = -1, acknowledged = -1
    private var phase = Phase.launch
    private enum Phase { case launch, empty, filling, typing, scrolling, drain, finished }

    init(context: NativeContext) {
        events = FrameObserverEvents(context: context)
        super.init()
        mach_timebase_info(&timebase)
        status.alignment = .center
        status.font = .monospacedSystemFont(ofSize: 11, weight: .medium)
    }

    private func ms(_ time: UInt64) -> Double {
        Double(time - start) * Double(timebase.numer) / Double(timebase.denom) / 1_000_000
    }

    func update(_ options: Options) {
        acknowledged = options.index
        status.stringValue = acknowledged < 0 ? "Waiting for messages" : "Selected row \(acknowledged + 1)"
        if phase == .launch {
            phase = .empty
            Task { @MainActor [weak self] in
                try? await Task.sleep(for: .milliseconds(500))
                do { try await self?.observe() }
                catch { self?.fail("Window observation failed · \(error)") }
            }
        }
    }

    private func observe() async throws {
        guard phase == .empty, let window = status.window, let content = window.contentView,
              let screen = window.screen else { return fail("Missing window") }
        func find(_ v: NSView) -> NSTableView? {
            if let t = v as? NSTableView { return t }
            for child in v.subviews { if let result = find(child) { return result } }
            return nil
        }
        guard let table = find(content), table.numberOfRows == 0,
              window.frame.size == NSSize(width: 400, height: 535) else { return fail("Wrong initial viewport") }
        guard table.visibleRect.size == NSSize(width: 400, height: 471) || table.visibleRect.height == 0 else {
            return fail("Unexpected empty list bounds")
        }
        self.table = table
        // Explicitly limit discovery and capture to our own fixture process.
        let own = try await SCShareableContent.currentProcess
        guard let source = own.windows.first(where: { $0.windowID == window.windowNumber }) else {
            return fail("Benchmark window is unavailable")
        }
        let config = SCStreamConfiguration()
        config.width = Int(window.frame.width * window.backingScaleFactor)
        config.height = Int(window.frame.height * window.backingScaleFactor)
        config.showsCursor = false
        config.capturesAudio = false
        config.captureMicrophone = false
        config.ignoreShadowsSingleWindow = true
        config.pixelFormat = kCVPixelFormatType_32BGRA
        config.colorSpaceName = CGColorSpace.sRGB
        config.queueDepth = 5
        trial.maximumHz = max(1, screen.maximumFramesPerSecond)
        config.minimumFrameInterval = CMTime(value: 1, timescale: CMTimeScale(trial.maximumHz))
        let filter = SCContentFilter(desktopIndependentWindow: source)
        let stream = SCStream(filter: filter, configuration: config, delegate: nil)
        let output = WindowFrames { [weak self] sample in self?.receive(sample) }
        try stream.addStreamOutput(output, type: .screen, sampleHandlerQueue: DispatchQueue(label: "Mail frames"))
        self.output = output
        self.stream = stream
        try await stream.startCapture()
        let clock = screen.displayLink(target: self, selector: #selector(tick(_:)))
        link = clock
        clock.add(to: .main, forMode: .common)
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(18))
            if let self, phase != .finished { fail("No complete run in \(phase), \(trial.keyMs.count) keys") }
        }
    }

    private func receive(_ sample: WindowSample) {
        guard sample.time >= start else { return }
        switch phase {
        case .empty where sample.selection < 0:
            start = mach_absolute_time()
            phase = .filling
            expected = 0
            events.onFill()
        case .filling where sample.selection == 0 && sample.ink >= 40:
            trial.firstContentMs = ms(sample.time)
            phase = .typing
        case .typing where sample.selection == expected && trial.keyMs.count < 60:
            if trial.keyMs.count < requested { trial.keyMs.append(ms(sample.time)) }
        case .scrolling, .drain:
            if lastHash != sample.signature { trial.changedFrames.append(ms(sample.time)) }
        default: break
        }
        lastHash = sample.signature
    }

    private var requested = 0
    @objc private func tick(_ clock: CADisplayLink) {
        guard let table, let window = status.window else { return fail("Missing table") }
        if phase == .typing, acknowledged == expected, trial.keyMs.count == requested {
            guard table.numberOfRows == 145,
                  abs(table.rect(ofRow: 144).maxY - table.bounds.maxY) <= 1 else {
                return fail("Incorrect scroll extent")
            }
            guard table.visibleRect.width == 400 && table.visibleRect.height == 471 &&
                  abs(table.visibleRect.minY) < 1 else { return fail("Unexpected keyboard viewport") }
            if requested < 60 {
                let down = requested % 8 < 4
                let key = down ? "\u{F701}" : "\u{F700}"
                guard table.selectedRow == expected, window.firstResponder === table,
                      let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function, .numericPad],
                          timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                          characters: key, charactersIgnoringModifiers: key, isARepeat: false, keyCode: down ? 125 : 126)
                else { return fail("Selection or focus lost") }
                requested += 1
                expected += down ? 1 : -1
                start = mach_absolute_time()
                table.keyDown(with: event)
                return
            }
            start = mach_absolute_time()
            phase = .scrolling
        }
        if phase == .scrolling {
            guard let scroll = table.enclosingScrollView else { return fail("Missing scroll view") }
            let index = trial.scrollTargets.count + 1
            let y = ((table.bounds.height - table.visibleRect.height) * CGFloat(index) / 120).rounded()
            trial.scrollTargets.append(clock.targetTimestamp * 1000)
            scroll.contentView.scroll(to: NSPoint(x: 0, y: y))
            scroll.reflectScrolledClipView(scroll.contentView)
            if index == 120 {
                phase = .drain
                clock.invalidate()
                link = nil
                Task { @MainActor [weak self] in
                    try? await Task.sleep(for: .milliseconds(250))
                    self?.complete()
                }
            }
        }
    }

    private func complete() {
        guard phase == .drain, let first = trial.scrollTargets.first, trial.changedFrames.count > 1,
              let table, abs(table.visibleRect.maxY - table.bounds.height) <= 1,
              table.visibleRect.intersects(table.rect(ofRow: 144)),
              table.view(atColumn: 0, row: 144, makeIfNecessary: false) != nil else { return fail("Incomplete scroll") }
        trial.scrollTargets = trial.scrollTargets.map { $0 - first }
        guard let data = try? JSONEncoder().encode(trial) else { return fail("Missing results") }
        let result = String(decoding: data, as: UTF8.self)
        phase = .finished
        Task { @MainActor in
            try? await stream?.stopCapture()
            stream = nil
            output = nil
            events.onResult(result)
        }
    }

    private func fail(_ reason: String) {
        if phase != .finished { events.onFailure(reason) }
        dismantle()
    }

    func dismantle() {
        phase = .finished
        link?.invalidate()
        link = nil
        if let stream { Task { try? await stream.stopCapture() } }
        stream = nil
        output = nil
    }
}
