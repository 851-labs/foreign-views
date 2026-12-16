import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

@MainActor private var changes: [(String, Int)] = []
@MainActor private func model() -> Element {
    changes = []
    return Element(id: 1, kind: .native) { _, _, _, revision, bytes, length in
        MainActor.assumeIsolated {
            if let bytes, let value = try? JSONSerialization.jsonObject(with: Data(bytes: bytes, count: Int(length))) as? [String: Any],
               value["name"] as? String == "onChange", let string = value["value"] as? String {
                changes.append((string, Int(revision)))
            }
        }
    }
}

@MainActor private func host(_ view: NSView) -> NSWindow {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 340, height: 190),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = view
    view.layoutSubtreeIfNeeded()
    return window
}

@MainActor @Test func editorProtectsPendingTypingAndClampsUTF16Selections() throws {
    _ = NSApplication.shared
    let element = model()
    defer { withExtendedLifetime(element) {} }
    let control = EditorControl(context: NativeContext(element)), window = host(control.view)
    defer { control.dismantle(); window.close() }
    let view = try #require((control.view as? NSScrollView)?.documentView as? NSTextView)
    func apply(_ text: String, _ n: Int, reset: Int? = nil) {
        control.update(.init(text: text, editable: true, mono: true, size: 13, padding: 6, background: nil,
                             reset: reset, editSequence: n))
    }
    apply("A", 0)
    #expect(window.makeFirstResponder(view))
    for value in ["AB", "AB🌊C"] {
        view.string = value
        control.textDidChange(Notification(name: NSText.didChangeNotification, object: view))
    }
    #expect(changes.map(\.1) == [1, 2])
    #expect(changes.last?.0 == "AB🌊C")
    let emoji = NSRange(location: 2, length: 2)
    view.setSelectedRange(emoji)
    apply("AB", 1)
    #expect(view.string == "AB🌊C")
    #expect(view.selectedRange() == emoji)
    apply("AB🌊C", 2)
    #expect(view.selectedRange() == emoji)
    apply("XY🌊Z", 2)
    #expect(view.string == "XY🌊Z")
    #expect(view.selectedRange() == emoji)
    apply("a😀", 2)
    #expect(view.selectedRange() == NSRange(location: 1, length: 2))
    apply("x", 2, reset: 1)
    #expect(view.string == "x")
    #expect(view.selectedRange() == NSRange(location: 0, length: 0))
    #expect(window.firstResponder === view)
    #expect(changes.count == 2)
}

@MainActor @Test func editorKeepsMarkedTextLocalUntilCommit() throws {
    _ = NSApplication.shared
    let element = model()
    defer { withExtendedLifetime(element) {} }
    let control = EditorControl(context: NativeContext(element)), window = host(control.view)
    defer { control.dismantle(); window.close() }
    let editor = try #require((control.view as? NSScrollView)?.documentView as? NSTextView)
    func apply(_ text: String, _ n: Int) {
        control.update(.init(text: text, editable: true, mono: nil, size: nil, padding: nil,
                             background: nil, reset: nil, editSequence: n))
    }
    apply("", 0)
    #expect(window.makeFirstResponder(editor))
    editor.setMarkedText("に", selectedRange: NSRange(location: 1, length: 0), replacementRange: NSRange(location: 0, length: 0))
    #expect(editor.hasMarkedText())
    control.textDidChange(Notification(name: NSText.didChangeNotification, object: editor))
    let selection = editor.selectedRange()
    apply("stale", 0)
    #expect(editor.hasMarkedText())
    #expect(editor.string == "に")
    #expect(editor.selectedRange() == selection)
    #expect(changes.isEmpty)
    editor.insertText("日本", replacementRange: editor.markedRange())
    #expect(!editor.hasMarkedText())
    #expect(editor.string == "日本")
    #expect(changes.map(\.0) == ["日本"])
    apply("stale", 0)
    #expect(editor.string == "日本")
    apply("日本語", 1)
    #expect(editor.string == "日本語")
}

@MainActor @Test func searchKeepsTheCurrentFieldEditorAndRejectsAnOlderResult() throws {
    _ = NSApplication.shared
    let element = model()
    defer { withExtendedLifetime(element) {} }
    let control = SearchControl(context: NativeContext(element)), window = host(control.view)
    defer { control.dismantle(); window.close() }
    func apply(_ text: String, _ n: Int) {
        control.update(.init(placeholder: "Find", value: text, focusToken: nil, editSequence: n, reset: nil))
    }
    apply("", 0)
    #expect(window.makeFirstResponder(control.field))
    let editor = try #require(control.field.currentEditor() as? NSTextView)
    editor.insertText("a", replacementRange: NSRange(location: 0, length: 0))
    editor.insertText("b", replacementRange: NSRange(location: 1, length: 0))
    #expect(changes.map(\.0) == ["a", "ab"])
    #expect(changes.map(\.1) == [1, 2])
    editor.setSelectedRange(NSRange(location: 1, length: 0))
    apply("a", 1)
    #expect(control.field.stringValue == "ab")
    #expect(editor.selectedRange().location == 1)
    apply("AB", 2)
    #expect(editor.string == "AB")
    #expect(editor.selectedRange().location == 1)
    #expect(control.field.currentEditor() === editor)
    #expect(changes.count == 2)
    editor.setMarkedText("あ", selectedRange: NSRange(location: 1, length: 0), replacementRange: NSRange(location: 0, length: 2))
    #expect(editor.hasMarkedText())
    apply("old text", 2)
    #expect(editor.string == "あ")
    #expect(editor.hasMarkedText())
    #expect(changes.count == 2)
    editor.insertText("雨", replacementRange: editor.markedRange())
    #expect(!editor.hasMarkedText())
    #expect(changes.map(\.0) == ["a", "ab", "雨"])
    #expect(changes.last?.1 == 3)
    #expect(control.field.currentEditor() === editor)
}
