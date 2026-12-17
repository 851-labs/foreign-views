#if !FV_OMIT_SUMMARY_LIST
import AppKit
import ForeignViewsModules

struct SummaryRecord: Decodable {
    let id: Int
    let title, subtitle: String
    let detail, trailing, group: String?
}

struct SummaryMark: Decodable, Equatable {
    let id: Int
    let unread: Bool
    let flag: Int?
}

@MainActor final class SummaryTableView: NSTableView {
    // Autoresizing an already populated document can add a full viewport
    // to its height. Let AppKit measure the rows again when the clip resizes.
    override func resize(withOldSuperviewSize oldSize: NSSize) {
        super.resize(withOldSuperviewSize: oldSize)
        if superview?.bounds.height != oldSize.height { tile() }
    }

    var menuAtRow: ((Int) -> NSMenu?)?
    private var pendingFocus = false

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 109, event.modifierFlags.intersection([.control, .command, .shift, .option]) == .shift,
           selectedRow >= 0, let menu = menuAtRow?(selectedRow) {
            let frame = rect(ofRow: selectedRow)
            menu.popUp(positioning: nil, at: NSPoint(x: frame.midX, y: frame.midY), in: self)
            return
        }
        super.keyDown(with: event)
    }

    func focus() {
        if let window { window.makeFirstResponder(self) }
        else { pendingFocus = true }
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if pendingFocus, window != nil { pendingFocus = false; focus() }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        let index = row(at: convert(event.locationInWindow, from: nil))
        return index < 0 ? nil : menuAtRow?(index)
    }
}

@MainActor final class SummaryList: NSObject, NativeComponent, NativeCommandComponent, NSTableViewDataSource, NSTableViewDelegate {
    struct Options: Decodable {
        let revision: Int
        let selection: Int?
        let label, marks: String?
        let actions: [Action]?
    }

    struct Action: Decodable, Equatable {
        let id, label: String
        let icon, exceptGroup: String?
        let ifUnread, ifFlagged, separatorBefore: Bool?

        func applies(to record: SummaryRecord, mark: SummaryMark?) -> Bool {
            if let exceptGroup, exceptGroup == record.group { return false }
            if let ifUnread, ifUnread != (mark?.unread == true) { return false }
            if let ifFlagged, ifFlagged != (mark?.flag != nil) { return false }
            return true
        }
    }

    enum Command: Decodable {
        case focus, reveal(Int)
        init(from decoder: Decoder) throws {
            let call = try NativeCall(decoder)
            switch call.name {
            case "focus": try call.noValue(); self = .focus
            case "reveal": self = .reveal(try call.value(Int.self))
            default: throw NativeModuleError.invalidCommand
            }
        }
    }


    struct State {
        let options: Options
        let bytes: Data
        let records: [SummaryRecord]
        let index: [Int: Int]
        let marks: [Int: SummaryMark]
    }
    enum Invalid: Error { case snapshot, record, mark }

    // Keep the presentation data independent of selection and read/flag state.
    // A command or an unchanged search needs no new record buffer.
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard let data, data.count <= 32 * 1024 * 1024,
              (options.actions?.count ?? 0) <= 128,
              options.actions?.allSatisfy({ !$0.id.isEmpty && !$0.label.isEmpty }) ?? true,
              (1...9_007_199_254_740_991).contains(options.revision),
              options.revision >= (previous?.options.revision ?? 1) else { throw Invalid.snapshot }
        let records: [SummaryRecord], index: [Int: Int]
        if let previous, previous.options.revision == options.revision {
            guard previous.bytes == data else { throw Invalid.snapshot }
            records = previous.records
            index = previous.index
        } else {
            records = try JSONDecoder().decode([SummaryRecord].self, from: data)
            guard records.count <= 100_000 else { throw Invalid.snapshot }
            var positions = [Int: Int](minimumCapacity: records.count)
            for (i, record) in records.enumerated() {
                guard (1...9_007_199_254_740_991).contains(record.id),
                      positions.updateValue(i, forKey: record.id) == nil else { throw Invalid.record }
            }
            index = positions
        }
        let marks: [Int: SummaryMark]
        if let previous, previous.options.revision == options.revision, previous.options.marks == options.marks {
            marks = previous.marks
        } else {
            var values: [Int: SummaryMark] = [:]
            for mark in try JSONDecoder().decode([SummaryMark].self, from: Data((options.marks ?? "[]").utf8)) {
                guard index[mark.id] != nil, (0...0xffffff).contains(mark.flag ?? 0),
                      values.updateValue(mark, forKey: mark.id) == nil else { throw Invalid.mark }
            }
            marks = values
        }
        return State(options: options, bytes: data, records: records, index: index, marks: marks)
    }

    let table = SummaryTableView()
    let scroll = NSScrollView()
    var view: NSView { scroll }
    private let context: NativeContext
    private var state: State?
    private var applying = false

    init(context: NativeContext) {
        self.context = context
        super.init()
        table.headerView = nil
        table.style = .plain
        table.rowHeight = 80
        table.intercellSpacing = .zero
        table.backgroundColor = .clear
        table.usesAlternatingRowBackgroundColors = false
        table.allowsMultipleSelection = false
        table.allowsEmptySelection = true
        table.allowsColumnReordering = false
        table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        let column = NSTableColumn(identifier: SummaryCell.key)
        column.title = "Items"
        column.minWidth = 1
        column.width = 400
        column.resizingMask = .autoresizingMask
        table.addTableColumn(column)
        table.menuAtRow = { [weak self] row in self?.menu(row: row) }
        table.delegate = self
        table.dataSource = self
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.hasHorizontalScroller = false
        scroll.documentView = table
    }

    func update(_ next: State) {
        applying = true
        defer { applying = false }
        let old = state
        state = next
        if old == nil || old?.options.label != next.options.label {
            let label = next.options.label ?? "Items"
            table.tableColumns.first?.title = label
            table.setAccessibilityLabel(label)
        }
        let replace = old?.options.revision != next.options.revision
        if replace {
            table.reloadData()
        } else if old?.options.marks != next.options.marks {
            // Refresh marks in place. Keep the active row, focus and scroll anchor.
            table.enumerateAvailableRowViews { [self] row, i in
                guard next.records.indices.contains(i), row.numberOfColumns > 0, let cell = row.view(atColumn: 0) as? SummaryCell else { return }
                let id = next.records[i].id
                if next.marks[id] != old?.marks[id] {
                    cell.updateMark(next.marks[id], selected: table.selectedRow == i)
                }
            }
        }
        if replace || old?.options.selection != next.options.selection {
            if let id = next.options.selection, let i = next.index[id] {
                if table.selectedRow != i { table.selectRowIndexes([i], byExtendingSelection: false) }
                table.scrollRowToVisible(i)
            } else {
                table.deselectAll(nil)
                if replace && !next.records.isEmpty { table.scrollRowToVisible(0) }
            }
        }
    }

    func perform(_ command: Command) {
        switch command {
        case .focus: table.focus()
        case let .reveal(id):
            if let i = state?.index[id] { table.scrollRowToVisible(i) }
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { state?.records.count ?? 0 }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        if let old = table.makeView(withIdentifier: SummaryRow.key, owner: nil) as? SummaryRow { return old }
        let row = SummaryRow()
        row.identifier = SummaryRow.key
        return row
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard let state, state.records.indices.contains(row) else { return nil }
        let cell = table.makeView(withIdentifier: SummaryCell.key, owner: nil) as? SummaryCell ?? SummaryCell()
        let record = state.records[row], revision = state.options.revision, id = record.id
        cell.show(record, mark: state.marks[id], selected: row == table.selectedRow,
                  last: row == state.records.count - 1) { [weak self] in
            guard let self, self.state?.options.revision == revision, let index = self.state?.index[id] else { return false }
            self.table.focus()
            self.table.selectRowIndexes([index], byExtendingSelection: false)
            self.table.scrollRowToVisible(index)
            return true
        }
        cell.showMenu = { [weak self, weak cell] in
            guard let self, let cell, self.state?.options.revision == revision, let index = self.state?.index[id],
                  self.table.row(for: cell) == index, let menu = self.table.menuAtRow?(index) else { return false }
            return menu.popUp(positioning: nil, at: NSPoint(x: cell.bounds.midX, y: cell.bounds.midY), in: cell)
        }
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) {
        guard !applying, let state else { return }
        if state.records.indices.contains(table.selectedRow) {
            context.emit("onSelect", state.records[table.selectedRow].id, revision: state.options.revision)
        } else if let id = state.options.selection, let i = state.index[id] {
            applying = true
            table.selectRowIndexes([i], byExtendingSelection: false)
            applying = false
        }
    }

    private struct Target {
        let id: Int
        let revision: Int
        let action: Action
    }
    private struct Chosen: Encodable { let id: Int; let action: String }

    func menu(row: Int) -> NSMenu? {
        guard let state, state.records.indices.contains(row), let actions = state.options.actions else { return nil }
        let menu = NSMenu()
        let record = state.records[row], mark = state.marks[record.id]
        for action in actions where action.applies(to: record, mark: mark) {
            if action.separatorBefore == true && menu.numberOfItems > 0 { menu.addItem(.separator()) }
            let item = NSMenuItem(title: action.label, action: #selector(choose(_:)), keyEquivalent: "")
            if let icon = action.icon { item.image = NSImage(systemSymbolName: icon, accessibilityDescription: nil) }
            item.target = self
            item.representedObject = Target(id: record.id, revision: state.options.revision, action: action)
            menu.addItem(item)
        }
        return menu.items.isEmpty ? nil : menu
    }

    @objc private func choose(_ item: NSMenuItem) {
        guard let target = item.representedObject as? Target, let state,
              target.revision == state.options.revision, let row = state.index[target.id],
              state.options.actions?.contains(target.action) == true,
              target.action.applies(to: state.records[row], mark: state.marks[target.id]) else { return }
        context.emit("onAction", Chosen(id: target.id, action: target.action.id), revision: target.revision)
    }

    func dismantle() {
        table.delegate = nil
        table.dataSource = nil
        table.menuAtRow = nil
        state = nil
    }
}
#endif
