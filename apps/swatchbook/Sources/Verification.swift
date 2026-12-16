import AppKit
import ForeignViewsEmbedded

// Run with --check in a relocated release. Only exercise this process's own
// window, using the target and action supplied by the native AppKit adapter.
extension Studio {
    @MainActor func verifyEditors() async {
        do {
            var old: [NSButton] = []
            for choice in Renderer.allCases {
                renderer = choice
                try await wait("teardown of previous renderer") { old.allSatisfy { $0.action == nil && $0.target == nil } }
                palette = Palette.all[0]
                try await wait("two \(choice.title) panels") { controls.count == 2 && reflectsPalette }
                let controls = self.controls
                for (i, button) in controls.enumerated() {
                    let before = palette
                    var after = before
                    let step = Edit(channel: .rotate, value: nil)
                    if i == 0 { after.start.apply(step) } else { after.end.apply(step) }
                    guard let action = button.action, button.sendAction(action, to: button.target) else {
                        throw CheckError("No native action for \(choice.title)")
                    }
                    try await wait("independent color edit \(i)") { palette == after && reflectsPalette }
                }
                reverse()
                try await wait("swapped colors") { self.controls == controls && reflectsPalette }
                guard let action = controls[0].action else { throw CheckError("Lost button after Swift update") }
                var after = palette
                after.start.apply(Edit(channel: .rotate, value: nil))
                _ = controls[0].sendAction(action, to: controls[0].target)
                try await wait("input after swap") { palette == after && reflectsPalette }
                print("Swatchbook \(choice.title) · two live editors · three native actions")
                old = controls
            }
            // Type-check the exported source from a file without touching the user's clipboard.
            print(palette.source(direction))
            guard let window = old.first?.window else { throw CheckError("No editor window") }
            window.performClose(nil)
        } catch {
            FileHandle.standardError.write(Data("Swatchbook failed. \(error)\n".utf8))
            exit(1)
        }
    }

    private struct CheckError: Error {
        let detail: String
        init(_ detail: String) { self.detail = detail }
    }

    @MainActor private func wait(_ name: String, until predicate: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(5)
        while !predicate() {
            guard ContinuousClock.now < deadline else { throw CheckError(name) }
            try await Task.sleep(for: .milliseconds(15))
        }
    }

    @MainActor private var reflectsPalette: Bool {
        let hex = [palette.start, palette.end].map { String(format: "#%06X", $0.rgb) }
        let labels = visible(NSTextField.self).filter { $0.stringValue.hasPrefix("#") }
        return labels.map(\.stringValue) == hex && labels.allSatisfy { $0.isSelectable && !$0.isEditable }
    }

    @MainActor private var controls: [NSButton] {
        visible(NSButton.self).filter { $0.title == "Rotate 30°" && $0.target != nil }
    }

    @MainActor private func visible<T: NSView>(_ type: T.Type) -> [T] {
        func collect(_ view: NSView) -> [T] {
            if let value = view as? T { return [value] }
            return view.subviews.flatMap { collect($0) }
        }
        let views = NSApp.windows.filter { $0.isVisible != OffscreenHost.isRequested }
            .compactMap(\.contentView).flatMap { collect($0) }
        return views.sorted { $0.convert($0.bounds, to: nil).midX < $1.convert($1.bounds, to: nil).midX }
    }
}
