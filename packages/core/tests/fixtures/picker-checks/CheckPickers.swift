import AppKit
import ForeignViewsModules

@MainActor final class CheckPickers: NativeComponent {
    typealias Options = CheckPickersOptions
    let view = NSView()
    private let events: CheckPickersEvents
    private var test: Task<Void, Never>?
    private var latest: Options?

    init(context: NativeContext) { events = CheckPickersEvents(context:context) }
    func update(_ options: Options) {
        latest = options
        guard test == nil else { return }
        test = Task { [weak self] in
            guard let self else { return }
            let result = await exercise()
            if !Task.isCancelled { events.onResult(result) }
        }
    }
    func dismantle() { test?.cancel() }

    private var controls: [NSView] {
        guard let root = view.window?.contentView else { return [] }
        var all: [NSView] = []
        func collect(_ node: NSView) {
            all.append(node)
            for child in node.subviews { collect(child) }
        }
        collect(root)
        return all
    }

    private func wait(_ condition: () -> Bool) async -> Bool {
        for _ in 0..<150 {
            if Task.isCancelled { return false }
            if condition() { return true }
            try? await Task.sleep(for: .milliseconds(15))
        }
        return false
    }

    private func exercise() async -> String {
        let start = 1_782_059_400_000
        let ink = 0x186d67ff
        guard await wait({
            view.window != nil && controls.compactMap { $0 as? NSDatePicker }.count == 2
                && controls.compactMap { $0 as? NSColorWell }.count == 2
        }) else { return "missing picker controls" }
        let dates = controls.compactMap { $0 as? NSDatePicker }
        let wells = controls.compactMap { $0 as? NSColorWell }
        func synchronized(_ date: Int, _ color: Int) -> Bool {
            guard let window = view.window, latest?.date == date, latest?.color == color else { return false }
            return dates.allSatisfy { $0.window === window && UnixMilliseconds.encode($0.dateValue) == date }
                && wells.allSatisfy { $0.window === window && AppKitColorRGBA8.encode($0.color) == color }
        }
        guard await wait({ synchronized(start, ink) }) else { return "initial readback" }
        var color = ink
        for i in 0..<2 {
            let date = start + (i + 1) * 3_600_000
            let picker = dates[i]
            picker.dateValue = UnixMilliseconds.decode(date)
            guard picker.sendAction(picker.action, to: picker.target) else { return "date action \(i)" }
            guard await wait({ synchronized(date, color) }) else { return "date readback \(i)" }

            color = [0xfe6977bc, 0x0189ccff][i]
            let well = wells[i]
            well.color = AppKitColorRGBA8.decode(color)
            guard well.sendAction(well.action, to: well.target) else { return "color action \(i)" }
            guard await wait({ synchronized(date, color) }) else { return "color readback \(i)" }
        }
        return "verified"
    }
}
