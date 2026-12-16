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
            let result = await run()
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
            controls.contains { title($0) == (enabled ? "Enabled" : "Disabled") }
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
