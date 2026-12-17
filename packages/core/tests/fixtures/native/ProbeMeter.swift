import ForeignViewsModules
import AppKit

@MainActor final class ProbeMeter: NativeControllerComponent {
    private final class Panel: NSViewController {
        var appeared: (() -> Void)?
        override func viewDidAppear() {
            super.viewDidAppear()
            if parent != nil && view.window != nil { appeared?() }
        }
    }
    private final class Meter: NSLevelIndicator {
        var attached: (() -> Void)?
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            if window != nil { attached?() }
        }
    }
    private let panel = Panel()
    var controller: NSViewController { panel }
    typealias Options = ProbeMeterOptions
    private let meter = Meter()
    private let events: ProbeMeterEvents
    private var ready = false
    private var scales: [ProbeMeterScale] = []

    init(context: NativeContext) {
        events = ProbeMeterEvents(context: context)
        meter.levelIndicatorStyle = .continuousCapacity
        panel.view = meter
        // Hidden controllers get a window but never appear. Only the
        // visible variant tests AppKit's viewDidAppear callback.
        if ProcessInfo.processInfo.environment["FOREIGN_VIEWS_OFFSCREEN"] == "1" {
            meter.attached = { [weak self] in
                DispatchQueue.main.async { [weak self] in
                    guard let self, panel.parent != nil, meter.window?.isVisible == false else { return }
                    becameReady()
                }
            }
        } else {
            panel.appeared = { [weak self] in self?.becameReady() }
        }
    }

    func update(_ options: Options) {
        scales = options.scales
        meter.maxValue = Double(options.limit)
    }

    private func becameReady() {
        if !ready {
            ready = true
            events.onReady()
            // Exercise AppKit's keyboard-equivalent lookup in this fixture.
            // No event is posted to the system.
            DispatchQueue.main.async { [weak self] in
                guard let window = self?.meter.window,
                      let key = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
                        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                        context: nil, characters: "g", charactersIgnoringModifiers: "g", isARepeat: false, keyCode: 5)
                else { return }
                _ = NSApp.mainMenu?.performKeyEquivalent(with: key)
            }
        }
    }

    // The generated conformance infers Command from this parameter.
    func perform(_ command: ProbeMeterCommand) {
        switch command {
        case let .increment(amount):
            meter.doubleValue = max(0, min(meter.maxValue, meter.doubleValue + Double(amount)))
        case let .measure(request):
            guard scales.indices.contains(request.index) else { return }
            let scale = scales[request.index]
            events.onReport([ProbeMeterReport(reading: meter.doubleValue * scale.gain, request: request, scale: scale)])
            return
        case .reset:
            meter.doubleValue = 0
        }
        events.onLevel(meter.integerValue)
    }
}
