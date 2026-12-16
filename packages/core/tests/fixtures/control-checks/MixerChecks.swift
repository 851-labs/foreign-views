import AppKit
import ForeignViewsModules

/// Observe the actual controls in the fixture's own window. This module is
/// never part of the generated control declarations or a production app.
@MainActor final class MixerChecks: NativeComponent {
    typealias Options = MixerChecksOptions
    let view = NSView()
    private let events: MixerChecksEvents
    private var test: Task<Void, Never>?

    init(context: NativeContext) { events = MixerChecksEvents(context:context) }
    func update(_ options: Options) {
        guard test == nil else { return }
        test = Task { [weak self] in
            guard let self else { return }
            let result = await exercise()
            if !Task.isCancelled { events.onResult(result) }
        }
    }
    func dismantle() { test?.cancel() }

    private func find<T: NSView>(_ type: T.Type, matches: (T) -> Bool = { _ in true }) -> T? {
        func search(_ node: NSView) -> T? {
            if let value = node as? T, matches(value) { return value }
            for child in node.subviews {
                if let found = search(child) { return found }
            }
            return nil
        }
        return view.window?.contentView.flatMap(search)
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
        guard await wait({ find(NSTextField.self) { $0.stringValue == "25 off" } != nil }),
              let slider = find(NSSlider.self), let power = find(NSSwitch.self),
              let clear = find(NSButton.self, matches: { $0.title == "Clear" }),
              let output = find(NSTextField.self, matches: { $0.stringValue == "25 off" }) else {
            return "missing controls"
        }
        guard slider.minValue == 0, slider.maxValue == 100, slider.isContinuous, slider.doubleValue == 25,
              power.state == .off, !output.isEditable else { return "initial values" }

        // No yield until the entire burst has reached the host event queue.
        for n in 26...93 {
            slider.doubleValue = Double(n)
            guard slider.sendAction(slider.action,to:slider.target) else { return "slider target" }
        }
        power.state = .on
        guard power.sendAction(power.action, to:power.target) else { return "switch target" }
        guard await wait({ slider.doubleValue == 80 && power.state == .on && output.stringValue == "80 on" })
            else { return "clamp " + output.stringValue }
        clear.performClick(nil)
        guard await wait({ output.stringValue == "0 off" && slider.doubleValue == 0 && power.state == .off })
            else { return "clear " + output.stringValue }
        guard slider === find(NSSlider.self), power === find(NSSwitch.self),
              clear.window === view.window, output.window === view.window else { return "remounted" }
        return "verified"
    }
}
