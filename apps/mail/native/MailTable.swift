import AppKit
import ForeignViewsModules

struct MailRecord: Decodable {
    let id: Int
    let sender, folder, account, date, subject: String
}

struct MailMark: Decodable, Equatable {
    let id: Int
    let unread: Bool
    let flag: Int?
}

@MainActor final class MailListView: NSTableView {
    // Autoresizing an already populated document can add a full viewport
    // to its height. Let AppKit measure the rows again when the clip resizes.
    override func resize(withOldSuperviewSize oldSize: NSSize) {
        super.resize(withOldSuperviewSize: oldSize)
        if superview?.bounds.height != oldSize.height { tile() }
    }

    var menuAtRow: ((Int) -> NSMenu?)?
    private var pendingFocus = false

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

@MainActor final class MailTable: NSObject, NativeComponent, NSTableViewDataSource, NSTableViewDelegate {
    typealias Options = MailTableOptions
    typealias Command = MailTableCommand

    struct State {
        let options: Options
        let bytes: Data
        let records: [MailRecord]
        let index: [Int: Int]
        let marks: [Int: MailMark]
    }
    enum Invalid: Error { case snapshot, record, mark }

    // Keep the presentation data independent of selection and read/flag state.
    // A command or an unchanged search needs no new record buffer.
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard let data, data.count <= 32 * 1024 * 1024,
              (1...9_007_199_254_740_991).contains(options.revision),
              options.revision >= (previous?.options.revision ?? 1) else { throw Invalid.snapshot }
        let records: [MailRecord], index: [Int: Int]
        if let previous, previous.options.revision == options.revision {
            guard previous.bytes == data else { throw Invalid.snapshot }
            records = previous.records
            index = previous.index
        } else {
            records = try JSONDecoder().decode([MailRecord].self, from: data)
            guard records.count <= 100_000 else { throw Invalid.snapshot }
            var positions = [Int: Int](minimumCapacity: records.count)
            for (i, record) in records.enumerated() {
                guard (1...9_007_199_254_740_991).contains(record.id),
                      positions.updateValue(i, forKey: record.id) == nil else { throw Invalid.record }
            }
            index = positions
        }
        let marks: [Int: MailMark]
        if let previous, previous.options.revision == options.revision, previous.options.marks == options.marks {
            marks = previous.marks
        } else {
            var values: [Int: MailMark] = [:]
            for mark in try JSONDecoder().decode([MailMark].self, from: Data(options.marks.utf8)) {
                guard index[mark.id] != nil, (0...0xffffff).contains(mark.flag ?? 0),
                      values.updateValue(mark, forKey: mark.id) == nil else { throw Invalid.mark }
            }
            marks = values
        }
        return State(options: options, bytes: data, records: records, index: index, marks: marks)
    }

    let table = MailListView()
    let scroll = NSScrollView()
    var view: NSView { scroll }
    private let events: MailTableEvents
    private var state: State?
    private var applying = false

    init(context: NativeContext) {
        events = MailTableEvents(context: context)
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
        let column = NSTableColumn(identifier: MessageCell.key)
        column.title = "Messages"
        column.minWidth = 1
        column.width = 400
        column.resizingMask = .autoresizingMask
        table.addTableColumn(column)
        table.setAccessibilityLabel("Messages")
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
        let replace = old?.options.revision != next.options.revision
        if replace {
            table.reloadData()
        } else if old?.options.marks != next.options.marks {
            // Refresh marks in place. Keep the active row, focus and scroll anchor.
            table.enumerateAvailableRowViews { [self] row, i in
                guard next.records.indices.contains(i), row.numberOfColumns > 0, let cell = row.view(atColumn: 0) as? MessageCell else { return }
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

    func perform(_ command: MailTableCommand) {
        switch command {
        case .focus: table.focus()
        case let .reveal(id):
            if let i = state?.index[id] { table.scrollRowToVisible(i) }
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { state?.records.count ?? 0 }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        if let old = table.makeView(withIdentifier: MessageRow.key, owner: nil) as? MessageRow { return old }
        let row = MessageRow()
        row.identifier = MessageRow.key
        return row
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard let state, state.records.indices.contains(row) else { return nil }
        let cell = table.makeView(withIdentifier: MessageCell.key, owner: nil) as? MessageCell ?? MessageCell()
        let record = state.records[row], revision = state.options.revision, id = record.id
        cell.show(record, mark: state.marks[id], selected: row == table.selectedRow,
                  last: row == state.records.count - 1) { [weak self] in
            guard let self, self.state?.options.revision == revision, let index = self.state?.index[id] else { return false }
            self.table.focus()
            self.table.selectRowIndexes([index], byExtendingSelection: false)
            self.table.scrollRowToVisible(index)
            return true
        }
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) {
        guard !applying, let state else { return }
        if state.records.indices.contains(table.selectedRow) {
            events.onSelect(state.records[table.selectedRow].id, revision: state.options.revision)
        } else if let id = state.options.selection, let i = state.index[id] {
            applying = true
            table.selectRowIndexes([i], byExtendingSelection: false)
            applying = false
        }
    }

    private enum Action { case read, flag, inbox, archive, trash }
    private struct Target {
        let id: Int
        let revision: Int
        let mark: MailMark?
        let action: Action
    }

    func menu(row: Int) -> NSMenu? {
        guard let state, state.records.indices.contains(row) else { return nil }
        let menu = NSMenu()
        let record = state.records[row], mark = state.marks[record.id]
        func item(_ title: String, _ icon: String, _ action: Action) {
            let item = NSMenuItem(title: title, action: #selector(choose(_:)), keyEquivalent: "")
            item.image = NSImage(systemSymbolName: icon, accessibilityDescription: nil)
            item.target = self
            item.representedObject = Target(id: record.id, revision: state.options.revision, mark: mark, action: action)
            menu.addItem(item)
        }
        let unread = mark?.unread == true
        item(unread ? "Mark Message as Read" : "Mark Message as Unread", unread ? "envelope.open" : "envelope", .read)
        item(mark?.flag != nil ? "Unflag Message" : "Flag Message", mark?.flag != nil ? "flag.slash" : "flag", .flag)
        menu.addItem(.separator())
        if record.folder != "Inbox" { item("Return to Inbox", "tray", .inbox) }
        if record.folder != "Archive" { item("Archive Message", "archivebox", .archive) }
        if record.folder != "Trash" { item("Move to Trash", "trash", .trash) }
        return menu
    }

    @objc private func choose(_ item: NSMenuItem) {
        guard let target = item.representedObject as? Target, let state,
              target.revision == state.options.revision, state.index[target.id] != nil else { return }
        let id = target.id, rev = target.revision
        switch target.action {
        case .read where state.marks[id]?.unread == target.mark?.unread: events.onToggleRead(id, revision: rev)
        case .flag where state.marks[id]?.flag == target.mark?.flag: events.onToggleFlag(id, revision: rev)
        case .inbox: events.onInbox(id, revision: rev)
        case .archive: events.onArchive(id, revision: rev)
        case .trash: events.onTrash(id, revision: rev)
        default: break
        }
    }

    func dismantle() {
        table.delegate = nil
        table.dataSource = nil
        table.menuAtRow = nil
        state = nil
    }
}
