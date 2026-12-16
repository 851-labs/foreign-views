import ForeignViewsModules
import AppKit

@MainActor final class ProbeMeter: NativeComponent {
    typealias Options = ProbeMeterOptions
    typealias Command = ProbeMeterCommand
    private let meter = NSLevelIndicator()
    private let events: ProbeMeterEvents
    private var ready = false
    var view: NSView { meter }

    init(context: NativeContext) {
        events = ProbeMeterEvents(context: context)
        meter.levelIndicatorStyle = .continuousCapacity
    }

    func update(_ options: Options) {
        meter.maxValue = Double(options.limit)
        if !ready {
            ready = true
            events.onReady()
        }
    }

    func perform(_ command: Command) {
        switch command {
        case let .increment(amount):
            meter.doubleValue = max(0, min(meter.maxValue, meter.doubleValue + Double(amount)))
        case .reset:
            meter.doubleValue = 0
        }
        events.onLevel(meter.integerValue)
    }
}
