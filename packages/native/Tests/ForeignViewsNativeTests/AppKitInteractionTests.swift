import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

// AppKit supplies clickedRow on the double-action sender, independently of selection.
@MainActor private final class ActivationSource: NSTableView {
    var click = -1
    override var clickedRow: Int { click }
}

private func subjects(_ rows: [(String, String)], editing revision: Int? = nil) -> Data {
    let count = UInt32(rows.count) | (revision == nil ? 0 : 0x8000_0000)
    var data = Data(le(count) + le(1))
    if let revision { data.append(contentsOf: number(Double(revision))) }
    for (key, subject) in rows {
        for item in [key, subject] {
            data.append(contentsOf: le(UInt32(item.utf8.count)))
            data.append(contentsOf: item.utf8)
        }
    }
    return data
}

@MainActor @Test func filteredTableAppendsNewMatchesAndRoutesDoubleClicksByKey() async throws {
    _ = NSApplication.shared
    let events = Events()
    let control = TableControl(context: events.context)
    let window = host(control.view)
    defer { control.dismantle(); window.close() }
    let table = control.table
    let columns = #"[{"title":"Subject","width":320}]"#
    let initial = subjects([("a", "Archive"), ("b", "New"), ("c", "Archive"), ("d", "Archive")])
    let first = try TableControl.prepare(.init(columnSpec: columns, revision: 1, selection: "a",
        query: "new", focusToken: 1, selectFirst: true), data: initial, previous: nil)
    control.update(first)
    control.view.layoutSubtreeIfNeeded()
    await flushFocus()
    #expect(!window.isVisible && window.firstResponder === table)
    #expect(control.key(table.selectedRow) == "b")
    #expect(events.calls.map(\.name) == ["onCount", "onSelect"])
    #expect(events.calls.map(\.value) == ["1", "b"])

    // Both matches fall after the old result, in reverse edit order.
    let edits = subjects([("d", "New mail"), ("c", "New appointment")], editing: 1)
    let options = TableControl.Options(columnSpec: columns, revision: 2, selection: "a",
                                       query: "new", focusToken: 1, selectFirst: true)
    let second = try TableControl.prepare(options, data: edits, previous: first)
    control.update(second)
    #expect((0..<table.numberOfRows).compactMap(control.key) == ["b", "c", "d"])
    #expect(control.key(table.selectedRow) == "b")
    table.selectRowIndexes(IndexSet(integer: 1), byExtendingSelection: false)
    #expect(events.calls.last?.name == "onSelect")
    #expect(events.calls.last?.value == "c")
    #expect(events.calls.last?.revision == 2)
    let sender = ActivationSource()
    let action = try #require(table.doubleAction)
    let before = events.calls.count
    for row in [-1, 3, 2] {
        sender.click = row
        #expect(NSApp.sendAction(action, to: table.target, from: sender))
    }
    #expect(events.calls.count == before + 1)
    #expect(events.calls.last?.name == "onActivate")
    #expect(events.calls.last?.value == "d")
    #expect(events.calls.last?.revision == 2)
    #expect(control.key(table.selectedRow) == "c")
    table.deselectAll(nil)
    #expect(events.calls.last?.name == "onSelect")
    #expect(events.calls.last?.value == "")

    var empty = options
    empty.query = "no matches"
    empty.focusToken = 2
    #expect(window.makeFirstResponder(nil))
    control.update(try TableControl.prepare(empty, data: edits, previous: second))
    events.mounted = false
    await flushFocus()
    #expect(window.firstResponder !== table)
    #expect(table.selectedRow == -1)
    #expect(events.calls.last?.name == "onSelect")
    #expect(events.calls.last?.value == "")
}

@MainActor private final class Events {
    var mounted = true
    var calls: [(name: String, value: String, revision: Int)] = []
    lazy var context = NativeContext(mounted: { [weak self] in self?.mounted == true }) { [weak self] json, revision in
        guard let fields = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              let name = fields["name"] as? String else {
            Issue.record("Malformed native event: \(json)")
            return
        }
        self?.calls.append((name, String(describing: fields["value"] ?? ""), revision))
    }
}

@MainActor @Test func commandButtonRoutesPressUntilDismantled() throws {
    _ = NSApplication.shared
    let events = Events()
    let control = ButtonControl(context: events.context)
    let button = try #require(control.view as? NSButton)
    control.update(.init(title: "New Message", symbol: nil, shortcut: "n", prominent: true, borderless: false))
    #expect(button.keyEquivalent == "n" && button.keyEquivalentModifierMask == [.command])
    #expect(button.sendAction(button.action, to: button.target))
    #expect(events.calls.map(\.name) == ["onPress"])
    control.dismantle()
    #expect(button.target == nil && button.action == nil)
}

// Flushing the queued focus request only requires one trip through the main queue.
@MainActor private func flushFocus() async {
    await withCheckedContinuation { continuation in
        DispatchQueue.main.async { continuation.resume() }
    }
}

@MainActor private func host(_ view: NSView) -> NSWindow {
    let window = WindowPresentation.hiddenWindow(rect: NSRect(x: 0, y: 0, width: 430, height: 180), style: .titled)
    window.isReleasedWhenClosed = false
    window.contentView = view
    view.layoutSubtreeIfNeeded()
    return window
}

@MainActor private final class FileSheet: OpenFileSheet {
    var url: URL?
    weak var parent: NSWindow?
    var cancelled = false
    private var completion: ((NSApplication.ModalResponse) -> Void)?

    func beginSheetModal(for window: NSWindow, completionHandler: @escaping (NSApplication.ModalResponse) -> Void) {
        parent = window
        completion = completionHandler
    }
    func finish(_ result: NSApplication.ModalResponse, url: URL? = nil) {
        self.url = url
        let handler = completion
        completion = nil
        handler?(result)
    }
    func cancel(_ sender: Any?) { cancelled = true }
}

@MainActor @Test func fileChooserConfiguresAnUnpresentedSingleFilePanel() throws {
    _ = NSApplication.shared
    let events = Events()
    let control = OpenControl(context: events.context)
    let panel = try #require(control.makeSheet() as? NSOpenPanel)
    #expect(!panel.isVisible && panel.sheetParent == nil)
    #expect(panel.canChooseFiles && !panel.canChooseDirectories && !panel.allowsMultipleSelection)
}

@MainActor @Test func fileChooserRoutesACommandOrPressToOneWindowAndOnlyEmitsLocalPaths() throws {
    _ = NSApplication.shared
    let events = Events()
    let decoder = JSONDecoder()
    let choose = try decoder.decode(OpenControl.Command.self, from: Data(#"{"name":"choose"}"#.utf8))
    for invalid in [#"{"name":"open"}"#, #"{"name":"choose","value":"file:///tmp/example"}"#] {
        #expect(throws: NativeModuleError.invalidCommand) {
            try decoder.decode(OpenControl.Command.self, from: Data(invalid.utf8))
        }
    }
    // A queued request can reach an offscreen projection before the window mounts.
    let detached = OpenControl(context: events.context)
    detached.perform(choose)
    detached.dismantle()
    #expect(events.calls.isEmpty)

    var panels: [FileSheet] = []
    let control = OpenControl(context: events.context) {
        let panel = FileSheet()
        panels.append(panel)
        return panel
    }
    let button = try #require(control.view as? NSButton)
    control.update(.init(title: "Import", symbol: "folder", shortcut: "o"))
    #expect(button.title == "Import" && button.image != nil && button.imagePosition == .imageLeading)
    #expect(button.keyEquivalent == "o" && button.keyEquivalentModifierMask == .command)
    control.update(.init(title: "Pick", symbol: nil, shortcut: nil))
    #expect(button.image == nil && button.imagePosition == .noImage && button.keyEquivalent.isEmpty)
    let window = host(button)
    defer { window.close() }
    button.isEnabled = false
    control.perform(choose)
    #expect(panels.isEmpty)
    button.isEnabled = true
    #expect(button.sendAction(button.action, to: button.target))
    control.perform(choose)
    try #require(panels.count == 1)
    let first = panels[0]
    #expect(first.parent === window)
    let local = URL(fileURLWithPath: "/tmp/Résumé 1.log")
    first.finish(.cancel, url: local)
    control.perform(choose)
    try #require(panels.last).finish(.OK, url: URL(string: "https://example.com/file"))
    control.perform(choose)
    try #require(panels.last).finish(.OK)
    #expect(events.calls.isEmpty)
    control.perform(choose)
    try #require(panels.last).finish(.OK, url: local)
    #expect(events.calls.map(\.name) == ["onOpen"])
    #expect(events.calls.first?.value == local.path)

    control.perform(choose)
    let pending = try #require(panels.last)
    control.dismantle()
    #expect(pending.cancelled)
    #expect(button.target == nil && button.action == nil)
    pending.finish(.OK, url: local)
    #expect(events.calls.count == 1)
}

@MainActor @Test func searchFocusIsEdgeTriggeredAndSubmitUsesTheCurrentText() async throws {
    _ = NSApplication.shared
    let events = Events()
    let control = SearchControl(context: events.context)
    let field = control.field
    let window = host(control.view)
    defer { control.dismantle(); window.close() }
    func requestFocus(_ token: Int) {
        control.update(.init(placeholder: "Find", value: "Résumé", focusToken: token, editSequence: 0, reset: nil))
    }
    requestFocus(1)
    await flushFocus()
    let editor = try #require(field.currentEditor())
    #expect(window.firstResponder === editor)
    #expect(field.sendAction(field.action, to: field.target))
    #expect(events.calls.map(\.name) == ["onSubmit"])
    #expect(events.calls.first?.value == "Résumé")
    #expect(window.makeFirstResponder(nil))
    control.controlTextDidEndEditing(Notification(name: NSControl.textDidEndEditingNotification, object: field))
    #expect(events.calls.count == 1)
    requestFocus(1)
    await flushFocus()
    #expect(field.currentEditor() == nil)
    requestFocus(2)
    events.mounted = false
    await flushFocus()
    #expect(field.currentEditor() == nil)
}

@MainActor @Test func editorFinishesMarkedTextExactlyOnceWithTheSelectedBackground() throws {
    _ = NSApplication.shared
    let events = Events()
    let control = EditorControl(context: events.context)
    let scroll = try #require(control.view as? NSScrollView)
    let editor = try #require(scroll.documentView as? NSTextView)
    let window = host(scroll)
    defer { control.dismantle(); window.close() }
    control.update(.init(text: "", editable: true, mono: false, size: 14, padding: 5,
                         background: 0x225588, reset: nil, editSequence: nil))
    #expect(editor.backgroundColor == NSColor(srgbRed: 2/15, green: 5/15, blue: 8/15, alpha: 1))
    #expect(scroll.backgroundColor == editor.backgroundColor)
    #expect(window.makeFirstResponder(editor))
    editor.setMarkedText("雨", selectedRange: NSRange(location: 1, length: 0),
                         replacementRange: NSRange(location: 0, length: 0))
    control.textDidChange(Notification(name: NSText.didChangeNotification, object: editor))
    #expect(editor.hasMarkedText() && events.calls.isEmpty)
    let end = Notification(name: NSText.didEndEditingNotification, object: editor)
    control.textDidEndEditing(end)
    control.textDidEndEditing(end)
    #expect(events.calls.map(\.name) == ["onChange"])
    #expect(events.calls.first?.value == "雨")
    #expect(events.calls.first?.revision == 1)
}
