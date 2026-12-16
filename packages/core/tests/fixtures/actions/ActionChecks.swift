import AppKit
import SwiftUI
import ForeignViewsModules

struct ActionScene: View {
    let options: ActionSceneOptions
    let events: ActionSceneEvents
    let children: NativeChildren

    var body: some View {
        children.environment(\.accessibilityEnabled, true)
    }
}

/// A test observer in the same window. Invoke each SwiftUI control through
/// its accessibility action, then wait for the app's acknowledgement.
@MainActor final class ActionChecks: NativeComponent {
    typealias Options = ActionChecksOptions
    let view = NSView()
    private let events: ActionChecksEvents
    private var task: Task<Void, Never>?
    private var phase = 0

    init(context: NativeContext) { events = ActionChecksEvents(context: context) }
    func update(_ options: Options) {
        phase = options.phase
        guard task == nil else { return }
        task = Task { [weak self] in
            guard let self else { return }
            let result = phase == -1 ? await reading() : await run()
            if !Task.isCancelled { events.onResult(result) }
        }
    }

    func dismantle() { task?.cancel() }

    // Some SwiftUI elements implement the public AX methods individually
    // without conforming to NSAccessibilityProtocol.
    private var controls: [AnyObject] {
        guard let root = view.window?.contentView else { return [] }
        var nodes: [AnyObject] = []
        func collect(_ node: AnyObject, _ depth: Int) {
            guard depth <= 32, nodes.count < 256 else { return }
            nodes.append(node)
            for child in node.accessibilityChildren?() ?? [] { collect(child as AnyObject, depth+1) }
        }
        collect(root, 0)
        return nodes
    }

    private func title(_ node: AnyObject) -> String {
        let value: Any? = node.accessibilityValue?()
        return [node.accessibilityLabel?(), node.accessibilityTitle?(), value as? String]
            .compactMap { $0 }.first { !$0.isEmpty } ?? ""
    }

    private func wait(_ condition: () -> Bool) async -> Bool {
        for _ in 0..<120 {
            if Task.isCancelled { return false }
            if condition() { return true }
            try? await Task.sleep(for: .milliseconds(20))
        }
        return false
    }

    private func button(_ name: String) -> AnyObject? {
        controls.first { title($0) == name && [.button, .checkBox].contains($0.accessibilityRole?()) }
    }

    private func reflects(_ enabled: Bool) -> Bool {
        let raw: Any? = button("Notifications")?.accessibilityValue?()
        return (raw as? NSNumber)?.boolValue == enabled &&
            button("Reset")?.isAccessibilityEnabled?() == enabled &&
            controls.contains { title($0) == (enabled ? "Enabled" : "Disabled") }
    }

    private func inventory() -> String {
        controls.map { node in
            let value: Any? = node.accessibilityValue?()
            return (node.accessibilityRole?()?.rawValue ?? "?") + " " + title(node) + " " + String(describing: value)
        }.joined(separator:" / ")
    }

    private func reading() async -> String {
        func toggle(_ on: Bool) -> Bool {
            let name = "Show pages left"
            let value: Any? = button(name)?.accessibilityValue?()
            return (value as? NSNumber)?.boolValue == on && controls.filter { title($0) == name }.count == 1
        }
        guard await wait({ toggle(false) && button("Read to page 58") != nil }) else {
            print("[reading] missing action " + inventory())
            return inventory()
        }
        func gauge(_ page: Double) -> Bool {
            let element = controls.first(where: { title($0) == "Reading progress" })
            let value: Any? = element?.accessibilityValue?()
            guard let progress = value as? NSNumber else { return false }
            return abs(progress.doubleValue - page / 120) < 0.001
        }
        guard gauge(48) else { return "initial gauge" }
        // Advance the backing control through target-action. The native
        // arrow cells expose no reliable in-process accessibility press.
        func find(_ node: NSView) -> NSStepper? {
            if let stepper = node as? NSStepper { return stepper }
            for child in node.subviews { if let hit = find(child) { return hit } }
            return nil
        }
        guard let root = view.window?.contentView, let stepper = find(root) else { return "missing NSStepper" }
        stepper.doubleValue += stepper.increment
        guard stepper.sendAction(stepper.action, to: stepper.target) else { return "increment" }
        guard await wait({ button("Read to page 59") != nil && gauge(49) }),
              button("Show pages left")?.accessibilityPerformPress?() == true,
              await wait({ toggle(true) && controls.contains(where: { title($0) == "71 left" }) }) else {
            print("[reading] after toggle " + inventory())
            return "binding"
        }
        guard button("Start over")?.accessibilityPerformPress?() == true,
              await wait({ button("Read to page 10") != nil && gauge(0) }) else { return "reset" }
        return "verified"
    }

    private func run() async -> String {
        guard await wait({ reflects(false) && button("Reset") != nil }) else {
            return controls.map { ($0.accessibilityRole?()?.rawValue ?? "?") + " " + title($0) }.joined(separator: "/")
        }
        guard button("Notifications")?.accessibilityPerformPress?() == true else { return "toggle" }
        guard await wait({ phase == 1 && reflects(true) }) else {
            return "binding \(phase)"
        }
        guard button("Reset")?.accessibilityPerformPress?() == true else { return "button" }
        guard await wait({ phase == 2 && reflects(false) }) else {
            return "action \(phase)"
        }
        return "verified"
    }
}
