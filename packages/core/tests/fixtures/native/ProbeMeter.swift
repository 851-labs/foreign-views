import ForeignViewsModules
import AppKit

@MainActor final class ProbeMeter: NativeComponent {
    typealias Options = ProbeMeterOptions
    typealias Command = ProbeMeterCommand
    private let meter = NSLevelIndicator()
    private let events: ProbeMeterEvents
    private var ready = false
    private var scales: [ProbeMeterScale] = []
    var view: NSView { meter }

    init(context: NativeContext) {
        events = ProbeMeterEvents(context: context)
        meter.levelIndicatorStyle = .continuousCapacity
    }

    func update(_ options: Options) {
        scales = options.scales
        meter.maxValue = Double(options.limit)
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

    func perform(_ command: Command) {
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
