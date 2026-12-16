#if !FV_OMIT_SUMMARY_LIST
import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

@MainActor struct SummaryListTests {
    private let records = Data(#"[{"id":1,"title":"Luna","subtitle":"Issue","group":"Open"},{"id":2,"title":"Harbor","subtitle":"Report"}]"#.utf8)
    private func options(_ revision: Int, _ marks: String? = nil) throws -> SummaryList.Options {
        let actions = try JSONDecoder().decode([SummaryList.Action].self, from: Data(#"""
        [
          {"id":"reopen","label":"Reopen","exceptGroup":"Open"},
          {"id":"star","label":"Star","ifFlagged":false},
          {"id":"star","label":"Unstar","ifFlagged":true},
          {"id":"read","label":"Mark read","ifUnread":true}
        ]
        """#.utf8))
        return .init(revision: revision, selection: 2, label: "Issues", marks: marks, actions: actions)
    }

    @Test func dataValidationAndMenuTargeting() throws {
        _ = NSApplication.shared
        var received: [String] = []
        let control = SummaryList(context: NativeContext(mounted: { true }) { value, revision in
            received.append(String(revision) + value)
        })
        defer { control.dismantle() }
        let initial = try SummaryList.prepare(options(1), data: records, previous: nil)
        control.update(initial)
        #expect(control.table.selectedRow == 1)
        let menu = try #require(control.menu(row: 0))
        #expect(menu.items.map(\.title) == ["Star"])
        menu.performActionForItem(at: 0)
        #expect(received.count == 1 && received[0].hasPrefix("1") && received[0].contains("\"id\":1"))
        let marked = try SummaryList.prepare(options(1, #"[{"id":1,"unread":true,"flag":300}]"#), data: records, previous: initial)
        control.update(marked)
        menu.performActionForItem(at: 0)
        #expect(received.count == 1)
        let changed = try #require(control.menu(row: 0))
        #expect(changed.items.map(\.title) == ["Unstar", "Mark read"])
        let cell = try #require(control.tableView(control.table, viewFor: nil, row: 0) as? SummaryCell)
        #expect(cell.accessibilityValue() as? String == "Unread, Flagged, Luna, Issue")
        let replaced = try SummaryList.prepare(options(2), data: records, previous: marked)
        control.update(replaced)
        changed.performActionForItem(at: 1)
        #expect(received.count == 1)
        #expect(!cell.accessibilityPerformPress())
        for marks in [#"[{"id":3,"unread":true}]"#, #"[{"id":1,"unread":false,"flag":-5}]"#] {
            #expect(throws: SummaryList.Invalid.self) {
                try SummaryList.prepare(options(2, marks), data: records, previous: replaced)
            }
        }
        #expect(throws: SummaryList.Invalid.self) {
            try SummaryList.prepare(options(2), data: Data("[]".utf8), previous: replaced)
        }
        #expect(throws: SummaryList.Invalid.self) {
            try SummaryList.prepare(options(1), data: records, previous: replaced)
        }
    }
}
#endif
