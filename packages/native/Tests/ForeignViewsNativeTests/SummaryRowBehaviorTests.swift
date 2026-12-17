#if !FV_OMIT_SUMMARY_LIST
import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

// Record AppKit's anchor instead of entering a menu tracking loop.
private final class RowMenu: NSMenu {
    private(set) var location: NSPoint?
    private(set) weak var anchor: NSView?

    override func popUp(positioning item: NSMenuItem?, at location: NSPoint, in view: NSView?) -> Bool {
        self.location = location
        self.anchor = view
        return true
    }
}

@MainActor struct SummaryRowBehaviorTests {
    private let records = Data(#"""
      [
        {"id":10,"title":"Ada","subtitle":"Update","detail":"Inbox","trailing":"09:44"},
        {"id":20,"title":"Bob","subtitle":"Revisit"},
        {"id":30,"title":"Cam","subtitle":"Travel"},
        {"id":40,"title":"Dan","subtitle":"Review"},
        {"id":50,"title":"Eva","subtitle":"Archive"}
      ]
      """#.utf8)

    private func options(_ selection: Int? = nil, marks: String? = nil, actions: [SummaryList.Action]? = nil) -> SummaryList.Options {
        .init(revision: 1, selection: selection, label: nil, marks: marks, actions: actions)
    }

    private func command(_ text: String) throws -> SummaryList.Command {
        try JSONDecoder().decode(SummaryList.Command.self, from: Data(text.utf8))
    }

    private func window() -> NSWindow {
        let frame = NSRect(x: 0, y: 0, width: 420, height: 210)
        let host = WindowPresentation.hiddenWindow(rect: frame, style: [.titled, .resizable])
        host.isReleasedWhenClosed = false
        return host
    }

    @Test func invalidCommandsAndSnapshotsAreRejectedBeforeChangingState() throws {
        for call in [#"{"name":"focus","value":0}"#, #"{"name":"reveal","value":"20"}"#,
                     #"{"name":"reveal"}"#, #"{"name":"delete","value":20}"#] {
            #expect(throws: (any Error).self) { try command(call) }
        }
        let marks = #"[{"id":10,"unread":true}]"#
        let first = try SummaryList.prepare(options(marks: marks), data: records, previous: nil)
        let retained = try SummaryList.prepare(options(20, marks: marks), data: records, previous: first)
        #expect(retained.marks == first.marks && retained.index == first.index)
        #expect(retained.options.selection == 20)
        func action(_ id: String, _ label: String) -> SummaryList.Action {
            .init(id: id, label: label, icon: nil, exceptGroup: nil, ifUnread: nil, ifFlagged: nil, separatorBefore: nil)
        }
        let repeated = Array(repeating: action("mark", "Mark"), count: 129)
        for invalid in [options(actions: [action("", "Empty")]), options(actions: [action("mark", "")]),
                        options(actions: repeated), options(marks: #"[{"id":10,"unread":true},{"id":10,"unread":false}]"#)] {
            #expect(throws: SummaryList.Invalid.self) {
                try SummaryList.prepare(invalid, data: records, previous: retained)
            }
        }
        let duplicate = Data(#"[{"id":1,"title":"A","subtitle":"a"},{"id":1,"title":"B","subtitle":"b"}]"#.utf8)
        #expect(throws: SummaryList.Invalid.self) { try SummaryList.prepare(options(), data: duplicate, previous: nil) }
    }

    @Test func markEditsUpdateMountedRowsWithoutChangingSelectionOrFocus() throws {
        _ = NSApplication.shared
        var selected: [Int] = []
        let control = SummaryList(context: NativeContext(mounted: { true }) { text, revision in
            let event = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
            #expect(revision == 1 && event?["name"] as? String == "onSelect")
            if let value = event?["value"] as? Int { selected.append(value) }
        })
        let table = control.table
        let host = window()
        defer { control.dismantle(); host.close() }
        control.perform(try command(#"{"name":"focus"}"#))
        host.contentView = control.view
        let initial = try SummaryList.prepare(options(10), data: records, previous: nil)
        control.update(initial)
        control.view.layoutSubtreeIfNeeded()
        #expect(host.firstResponder === table)
        #expect(table.tableColumns.first?.title == "Items")
        #expect(table.selectedRow == 0)
        let first = try #require(table.view(atColumn: 0, row: 0, makeIfNecessary: true) as? SummaryCell)
        let second = try #require(table.view(atColumn: 0, row: 1, makeIfNecessary: true) as? SummaryCell)
        #expect(first.accessibilityLabel() == "Ada, Update, Inbox, 09:44")
        let marks = #"[{"id":10,"unread":true,"flag":255}]"#
        let changed = try SummaryList.prepare(options(10, marks: marks), data: records, previous: initial)
        control.update(changed)
        #expect(first === table.view(atColumn: 0, row: 0, makeIfNecessary: false))
        #expect(first.accessibilityLabel() == "Unread, Flagged, Ada, Update, Inbox, 09:44")
        #expect(second.accessibilityLabel() == "Bob, Revisit")
        #expect(selected.isEmpty && table.selectedRow == 0)
        #expect(second.accessibilityPerformPress())
        #expect(selected == [20] && table.selectedRow == 1)
        table.deselectAll(nil)
        #expect(table.selectedRow == 0 && selected == [20])
        #expect(host.firstResponder === table)
        control.perform(try command(#"{"name":"reveal","value":50}"#))
        #expect(table.visibleRect.intersects(table.rect(ofRow: 4)))
        host.setContentSize(NSSize(width: 360, height: 280))
        control.view.layoutSubtreeIfNeeded()
        #expect(abs(table.bounds.maxY - table.rect(ofRow: 4).maxY) <= 1)
        #expect(table.selectedRow == 0 && selected == [20])
        control.update(try SummaryList.prepare(options(), data: records, previous: changed))
        #expect(table.selectedRow == -1 && selected == [20])
        #expect(!host.isVisible && !host.isKeyWindow)
    }

    @Test func keyboardSelectionEmitsAKeyAndANewUnselectedSnapshotReturnsToTheTop() throws {
        _ = NSApplication.shared
        var selected: [Int] = []
        let control = SummaryList(context: NativeContext(mounted: { true }) { text, _ in
            let event = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
            if let id = event?["value"] as? Int { selected.append(id) }
        })
        let table = control.table
        let host = window()
        host.contentView = control.view
        defer { control.dismantle(); host.close() }
        let first = try SummaryList.prepare(options(40), data: records, previous: nil)
        control.update(first)
        control.view.layoutSubtreeIfNeeded()
        control.perform(.focus)
        let down = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function, .numericPad],
            timestamp: 0, windowNumber: host.windowNumber, context: nil, characters: "\u{F701}",
            charactersIgnoringModifiers: "\u{F701}", isARepeat: false, keyCode: 125))
        table.keyDown(with: down)
        #expect(table.selectedRow == 4 && selected == [50])
        #expect(!table.visibleRect.intersects(table.rect(ofRow: 0)))
        let next = SummaryList.Options(revision: 2, selection: nil, label: "New inbox", marks: nil, actions: nil)
        control.update(try SummaryList.prepare(next, data: records, previous: first))
        #expect(table.selectedRow == -1 && selected == [50])
        #expect(table.visibleRect.intersects(table.rect(ofRow: 0)))
        #expect(table.tableColumns.first?.title == "New inbox")
    }

    @Test func pointerKeyboardAndAccessibilityMenusAddressTheirOwnRows() throws {
        _ = NSApplication.shared
        let control = SummaryList(context: NativeContext(mounted: { true }) { _, _ in Issue.record("A menu changed selection") })
        let table = control.table
        let host = window()
        host.contentView = control.view
        defer { control.dismantle(); host.close() }
        let actions = try JSONDecoder().decode([SummaryList.Action].self, from: Data(#"""
          [
            {"id":"read","label":"Read","separatorBefore":true},
            {"id":"flag","label":"Flag","separatorBefore":true,"icon":"flag"}
          ]
          """#.utf8))
        let state = try SummaryList.prepare(options(20, actions: actions), data: records, previous: nil)
        control.update(state)
        control.view.layoutSubtreeIfNeeded()
        let cell = try #require(table.view(atColumn: 0, row: 0, makeIfNecessary: true) as? SummaryCell)
        let point = table.convert(NSPoint(x: 50, y: 40), to: nil)
        let click = try #require(NSEvent.mouseEvent(with: .rightMouseDown, location: point, modifierFlags: [],
            timestamp: 0, windowNumber: host.windowNumber, context: nil, eventNumber: 1, clickCount: 1, pressure: 1))
        let menu = try #require(table.menu(for: click))
        #expect(menu.numberOfItems == 3)
        #expect(menu.items[0].title == "Read" && menu.items[1].isSeparatorItem)
        #expect(menu.items[2].title == "Flag" && menu.items[2].image != nil)
        let recorder = RowMenu()
        var requested: [Int] = []
        table.menuAtRow = { row in requested.append(row); return recorder }
        let shortcut = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.shift, .function],
            timestamp: 0, windowNumber: host.windowNumber, context: nil, characters: "\u{F70D}",
            charactersIgnoringModifiers: "\u{F70D}", isARepeat: false, keyCode: 109))
        table.keyDown(with: shortcut)
        let frame = table.rect(ofRow: 1)
        #expect(recorder.anchor === table)
        #expect(recorder.location == NSPoint(x: frame.midX, y: frame.midY))
        #expect(cell.accessibilityPerformShowMenu())
        #expect(recorder.anchor === cell)
        #expect(recorder.location == NSPoint(x: cell.bounds.midX, y: cell.bounds.midY))
        #expect(requested == [1, 0] && table.selectedRow == 1)
        cell.prepareForReuse()
        #expect(!cell.accessibilityPerformShowMenu() && !cell.accessibilityPerformPress())
        #expect(requested == [1, 0])
        #expect(!host.isVisible)
    }

    @Test func cellLayoutReservesSpaceForTheTrailingLabelsAndMovesTheFlag() throws {
        _ = NSApplication.shared
        let bounds = NSRect(x: 0, y: 0, width: 420, height: 80)
        let cell = SummaryCell(frame: bounds)
        let first = try #require(SummaryList.prepare(options(), data: records, previous: nil).records.first)
        cell.show(first, mark: SummaryMark(id: 10, unread: true, flag: 0xff0000),
                  selected: false, last: false, open: { true })
        cell.layoutSubtreeIfNeeded()
        let labels = cell.subviews.compactMap { $0 as? NSTextField }
        let title = try #require(labels.first { $0.stringValue == "Ada" })
        let detail = try #require(labels.first { $0.stringValue == "Inbox" })
        let time = try #require(labels.first { $0.stringValue == "09:44" })
        let flag = try #require(cell.subviews.compactMap { $0 as? NSImageView }.first)
        #expect(title.frame.maxX < detail.frame.minX && detail.frame.maxX < time.frame.minX)
        #expect(time.frame.maxX == bounds.width - 18)
        #expect(flag.frame.minY == 24 && !flag.isHidden)
        cell.updateMark(SummaryMark(id: 10, unread: false, flag: 0xff0000), selected: true)
        cell.setFrameSize(NSSize(width: 80, height: 80))
        cell.layoutSubtreeIfNeeded()
        #expect(flag.frame.minY == 11)
        #expect(title.frame.width == 0 && detail.frame.width == 0)
        #expect(time.frame.width > 0 && time.frame.minX >= 38)
        #expect(title.textColor == .white)
        #expect(cell.accessibilityLabel() == "Flagged, Ada, Update, Inbox, 09:44")
    }

    @Test func rowSelectionLeavesTheOuterMarginsAndRuleClear() throws {
        _ = NSApplication.shared
        let image = try #require(NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 160, pixelsHigh: 80,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
            bytesPerRow: 0, bitsPerPixel: 0))
        let context = try #require(NSGraphicsContext(bitmapImageRep: image))
        let row = SummaryRow(frame: NSRect(x: 0, y: 0, width: 160, height: 80))
        row.isSelected = true
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = context
        context.cgContext.clear(row.bounds)
        row.drawSelection(in: row.bounds)
        #expect(image.colorAt(x: 80, y: 40)?.alphaComponent ?? 0 > 0)
        #expect(image.colorAt(x: 5, y: 40)?.alphaComponent == 0)
        #expect(image.colorAt(x: 155, y: 40)?.alphaComponent == 0)
        #expect(image.colorAt(x: 80, y: 0)?.alphaComponent == 0)
    }

    @Test func programmaticCellsDeclineArchivedConstruction() throws {
        _ = NSApplication.shared
        let data = try NSKeyedArchiver.archivedData(withRootObject: "Old record", requiringSecureCoding: true)
        let decoder = try NSKeyedUnarchiver(forReadingFrom: data)
        defer { decoder.finishDecoding() }
        #expect(SummaryCell(coder: decoder) == nil)
    }
}
#endif
