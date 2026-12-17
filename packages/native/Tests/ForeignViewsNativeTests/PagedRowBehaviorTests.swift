#if !FV_OMIT_APPKIT_PAGED_TABLE
import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

// AppKit normally sets clickedRow inside a mouse tracking loop. The action
// sender supplies that coordinate without posting a system mouse event.
@MainActor private final class ClickedRowTable: NSTableView {
    var clicked = -1
    override var clickedRow: Int { clicked }
}

@MainActor struct PagedRowBehaviorTests {
    private let spec = #"[{"title":"Level","width":220,"colors":{"Warn":16711680},"secondary":true}]"#

    private func records(start: Int) -> Data {
        var page = Data(le(128) + le(1))
        for row in start..<(start + 128) {
            for value in ["key-\(row)", row == 1 ? "Warn" : "OK"] {
                page.append(contentsOf: le(UInt32(value.utf8.count)))
                page.append(contentsOf: value.utf8)
            }
        }
        return page
    }

    @Test func changesToVisiblePagesCancelPrefetchAndActivationUsesTheClickedKey() async throws {
        _ = NSApplication.shared
        var requests: [Int] = [], activations: [String] = []
        let control = PagedTableControl(context: NativeContext(mounted: { true }) { text, revision in
            let event = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
            #expect(revision == 7)
            switch event?["name"] as? String {
            case "onRequest": requests.append(event?["value"] as? Int ?? -2)
            case "onActivate": activations.append(event?["value"] as? String ?? "")
            default: Issue.record("Unexpected page event \(text)")
            }
        })
        let rect = NSRect(x: 0, y: 0, width: 320, height: 200)
        let window = WindowPresentation.hiddenWindow(rect: rect, style: .titled)
        window.isReleasedWhenClosed = false
        window.contentView = control.view
        defer { control.dismantle(); window.close() }

        let table = control.table
        var options = PagedTableControl.Options(columnSpec: spec, total: 384, pageSize: 128, revision: 7, focusToken: 1)
        var state = try PagedTableControl.prepare(options, data: nil, previous: nil)
        control.update(state)
        control.view.layoutSubtreeIfNeeded()
        // The main queue handles both the focus token and the first page request.
        await withCheckedContinuation { done in DispatchQueue.main.async { done.resume() } }
        #expect(requests == [0])
        #expect(window.firstResponder === table)
        #expect(!window.isVisible && !window.isKeyWindow)

        let action = try #require(table.doubleAction)
        let sender = ClickedRowTable()
        func activate(row: Int) {
            sender.clicked = row
            #expect(NSApp.sendAction(action, to: table.target, from: sender))
        }
        activate(row: -1)
        activate(row: 1)
        #expect(activations.isEmpty)

        func respond(_ start: Int) throws {
            options.pageStart = start
            options.pageToken = (options.pageToken ?? 0) + 1
            state = try PagedTableControl.prepare(options, data: records(start: start), previous: state)
            control.update(state)
            control.refresh()
        }
        try respond(0)
        try respond(128)
        #expect(requests == [0, 128])
        activate(row: 1)
        activate(row: 129)
        activate(row: 384)
        #expect(activations == ["key-1", "key-129"])
        #expect(table.selectedRow == -1)

        table.scrollRowToVisible(150)
        control.refresh()
        #expect(requests.last == 256)
        table.scrollRowToVisible(0)
        control.refresh()
        #expect(requests == [0, 128, 256, -1])
        #expect(control.requested == nil)
        try respond(256)
        #expect(control.pages[256] == nil)
        activate(row: 260)
        #expect(activations == ["key-1", "key-129"])
    }

    @Test func levelColorsYieldToSelectionAndRevertToTheCurrentValue() throws {
        _ = NSApplication.shared
        let column = try #require(TableColumn.decode(spec).first)
        let cell = column.cell(in: NSTableView(), id: .init("Level"), value: "Warn")
        let field = try #require(cell.textField)
        #expect(field.textColor == NSColor(fvRGB: 0xff0000))
        cell.backgroundStyle = .emphasized
        #expect(field.textColor == .alternateSelectedControlTextColor)
        column.update(value: "OK", in: cell)
        #expect(field.stringValue == "OK")
        #expect(field.textColor == .alternateSelectedControlTextColor)
        cell.backgroundStyle = .normal
        #expect(field.textColor == .secondaryLabelColor)
    }
}
#endif
