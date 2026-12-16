import ForeignViewsModules
import AppKit

struct TableColumn: Decodable, Equatable {
    let title: String
    let width: CGFloat
    let minWidth: CGFloat?
    let mono, secondary, bold: Bool?
    let colors: [String: Int]?
}

@MainActor final class TableControl: NSObject, NativeComponent, NSTableViewDataSource, NSTableViewDelegate {
    struct Options: Decodable {
        let columnSpec: String
        let revision: Int
        var selection, query, filterValue: String?
        var filterColumn, focusToken, revealToken: Int?
        var rowHeight: CGFloat?
        var header, alternating, reuse, selectFirst: Bool?
    }
    struct State {
        let options: Options
        let columns: [TableColumn]
        let records: TableRecords
    }

    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard let data, data.count <= 60 * 1024 * 1024, (1...9_007_199_254_740_991).contains(options.revision),
              options.revision >= (previous?.options.revision ?? 1),
              (12...1024).contains(options.rowHeight ?? 28) else { throw WireError.invalid("invalid table configuration") }
        let columns: [TableColumn]
        if let previous, previous.options.columnSpec == options.columnSpec { columns = previous.columns }
        else {
            columns = try JSONDecoder().decode([TableColumn].self, from: Data(options.columnSpec.utf8))
            guard (1...64).contains(columns.count), columns.allSatisfy({ column in
                let minimum = column.minWidth ?? 24
                return minimum >= 1 && column.width >= minimum && column.width <= 100_000
            }) else { throw WireError.invalid("invalid columns") }
        }
        if let col = options.filterColumn, !columns.indices.contains(col) { throw WireError.invalid("filter column") }
        let records: TableRecords
        if let previous, previous.records.bytes == data, columns.count == previous.columns.count,
           previous.records.baseRevision == nil || options.revision == previous.options.revision {
            records = previous.records
        } else {
            if let previous, options.revision <= previous.options.revision { throw WireError.invalid("stale table data") }
            records = try TableRecords(data, columns: columns.count,
                                       previous: previous?.records, revision: previous?.options.revision)
        }
        return State(options: options, columns: columns, records: records)
    }

    let table = NSTableView()
    let scroll = NSScrollView()
    var view: NSView { scroll }
    private let context: NativeContext
    private var state: State?
    private var filtered: [Int]?
    private var applying = false
    private(set) var cellRequests = 0
    private(set) var cellsMade = 0
    private(set) var rowsMade = 0

    init(context: NativeContext) {
        self.context = context
        super.init()
        table.allowsEmptySelection = true
        table.allowsMultipleSelection = false
        table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        table.allowsColumnReordering = false
        table.intercellSpacing = NSSize(width: 6, height: 1)
        table.delegate = self
        table.dataSource = self
        table.target = self
        table.doubleAction = #selector(activate)
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.hasHorizontalScroller = true
        scroll.autohidesScrollers = true
    }

    private func index(_ row: Int) -> Int? {
        guard let state, row >= 0 else { return nil }
        if let filtered { return filtered.indices.contains(row) ? filtered[row] : nil }
        return state.records.keys.indices.contains(row) ? row : nil
    }

    func key(_ row: Int) -> String? {
        guard let record = index(row) else { return nil }
        return state?.records.keys[record]
    }

    private func row(for record: Int) -> Int? {
        guard let filtered else { return record }
        var start = 0, end = filtered.count
        while start < end {
            let mid = (start + end) / 2
            if filtered[mid] < record { start = mid + 1 }
            else { end = mid }
        }
        return start < filtered.count && filtered[start] == record ? start : nil
    }

    private func position(_ key: String?) -> Int? {
        guard let key, let index = state?.records.lookup[key] else { return nil }
        return row(for: index)
    }

    // nil means that the visible index changed. An empty set means every
    // changed record is outside the current filter.
    private func updateIndex(_ next: State, edits: Bool) -> IndexSet? {
        let records = next.records, options = next.options
        let phrase = options.query?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""
        let scope = options.filterValue
        if phrase.isEmpty && scope == nil {
            filtered = nil
            return edits ? records.edited : nil
        }
        func matches(_ index: Int) -> Bool {
            if let scope, records.cells[index * records.columnCount + (options.filterColumn ?? 0)] != scope { return false }
            return phrase.isEmpty || records.search[index].contains(phrase)
        }
        guard edits, let old = filtered else {
            filtered = records.keys.indices.filter(matches)
            return nil
        }
        var refresh = IndexSet(), insert = IndexSet(), remove = IndexSet()
        for index in records.edited {
            if let position = row(for: index) {
                if matches(index) { refresh.insert(position) }
                else { remove.insert(index) }
            } else if matches(index) { insert.insert(index) }
        }
        if insert.isEmpty && remove.isEmpty { return refresh }
        // Keep source order without re-searching the untouched strings.
        var fresh: [Int] = []
        fresh.reserveCapacity(old.count + insert.count - remove.count)
        var items = insert.makeIterator()
        var added = items.next()
        for index in old {
            while let item = added, item < index {
                fresh.append(item)
                added = items.next()
            }
            if !remove.contains(index) { fresh.append(index) }
        }
        while let item = added {
            fresh.append(item)
            added = items.next()
        }
        filtered = fresh
        return nil
    }

    func update(_ next: State) {
        applying = true
        defer { applying = false }
        let old = state?.options, options = next.options
        let columnsChanged = next.columns != state?.columns
        let filtering = old?.query != options.query || old?.filterColumn != options.filterColumn
            || old?.filterValue != options.filterValue
        let rebuild = filtering || columnsChanged || old?.reuse != options.reuse
        let editing = !rebuild && next.records !== state?.records && old != nil && next.records.baseRevision == old?.revision
        var reload = rebuild || next.records !== state?.records
        let oldRow = table.selectedRow
        let selected = key(oldRow)
        // Keep a visible selection in view when the model moves its row. A
        // user who scrolled away should keep their current reading position.
        let followed = reload && selected != nil && table.visibleRect.intersects(table.rect(ofRow: oldRow))
        let requested = old?.selection != options.selection || old?.revealToken != options.revealToken
        state = next
        if columnsChanged {
            for column in table.tableColumns { table.removeTableColumn(column) }
            for (n, spec) in next.columns.enumerated() {
                let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("c" + String(n)))
                column.title = spec.title
                column.minWidth = spec.minWidth ?? 24
                column.width = spec.width
                table.addTableColumn(column)
            }
        }
        if old?.rowHeight != options.rowHeight || old == nil { table.rowHeight = options.rowHeight ?? 28 }
        if options.header == false { table.headerView = nil }
        else if table.headerView == nil { table.headerView = NSTableHeaderView() }
        table.usesAlternatingRowBackgroundColors = options.alternating ?? true

        if reload {
            if let rows = updateIndex(next, edits: editing) {
                reload = false
                if !rows.isEmpty {
                    table.reloadData(forRowIndexes: rows, columnIndexes: IndexSet(integersIn: next.columns.indices))
                }
            } else {
                table.reloadData()
                context.emit("onCount", numberOfRows(in: table), revision: options.revision)
            }
        }
        if requested || reload {
            let wanted = requested ? options.selection : (selected ?? options.selection)
            if let row = position(wanted) {
                if table.selectedRow != row { table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false) }
                if requested || filtering || (followed && row != oldRow) { table.scrollRowToVisible(row) }
            } else if options.selectFirst == true && numberOfRows(in: table) > 0 {
                table.selectRowIndexes(IndexSet(integer: 0), byExtendingSelection: false)
                table.scrollRowToVisible(0)
            } else {
                table.deselectAll(nil)
                if filtering && numberOfRows(in: table) > 0 { table.scrollRowToVisible(0) }
            }
            if reload, options.selectFirst == true, key(table.selectedRow) != wanted {
                context.emit("onSelect", key(table.selectedRow) ?? "", revision: options.revision)
            }
        }
        if let token = options.focusToken, token != old?.focusToken {
            DispatchQueue.main.async { [weak self] in
                guard let self, self.context.isMounted else { return }
                self.table.window?.makeFirstResponder(self.table)
            }
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { filtered?.count ?? state?.records.keys.count ?? 0 }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        let key = NSUserInterfaceItemIdentifier("row")
        if state?.options.reuse != false, let row = tableView.makeView(withIdentifier: key, owner: nil) as? NSTableRowView { return row }
        let rowView = NSTableRowView()
        if state?.options.reuse != false { rowView.identifier = key }
        rowsMade += 1
        return rowView
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard let id = column?.identifier, let col = Int(id.rawValue.dropFirst()),
              let state, state.columns.indices.contains(col), let record = index(row) else { return nil }
        cellRequests += 1
        let cell: NSTableCellView
        if state.options.reuse != false, let old = tableView.makeView(withIdentifier: id, owner: nil) as? NSTableCellView {
            cell = old
        } else {
            cell = NSTableCellView()
            if state.options.reuse != false { cell.identifier = id }
            let field = NSTextField(labelWithString: "")
            field.translatesAutoresizingMaskIntoConstraints = false
            field.lineBreakMode = .byTruncatingTail
            field.maximumNumberOfLines = 1
            cell.textField = field
            cell.addSubview(field)
            NSLayoutConstraint.activate([
                field.leadingAnchor.constraint(equalTo: cell.leadingAnchor, constant: 6),
                field.trailingAnchor.constraint(lessThanOrEqualTo: cell.trailingAnchor, constant: -4),
                field.centerYAnchor.constraint(equalTo: cell.centerYAnchor),
            ])
            cellsMade += 1
        }
        let field = cell.textField!
        let spec = state.columns[col]
        let value = state.records.cells[record * state.columns.count + col]
        let weight: NSFont.Weight = spec.bold == true ? .semibold : .regular
        field.font = spec.mono == true ? .monospacedSystemFont(ofSize: 12, weight: weight) : .systemFont(ofSize: 13, weight: weight)
        field.stringValue = value
        field.textColor = spec.colors?[value].map(NSColor.init(fvRGB:)) ?? (spec.secondary == true ? .secondaryLabelColor : .labelColor)
        return cell
    }

    func tableViewSelectionDidChange(_ note: Notification) {
        guard !applying, let state else { return }
        context.emit("onSelect", key(table.selectedRow) ?? "", revision: state.options.revision)
    }
    @objc private func activate() {
        guard let state, let id = key(table.clickedRow) else { return }
        context.emit("onActivate", id, revision: state.options.revision)
    }
    func dismantle() {
        table.delegate = nil
        table.dataSource = nil
        table.target = nil
        table.doubleAction = nil
        state = nil
        filtered = nil
    }
}
