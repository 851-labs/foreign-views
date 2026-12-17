#if !FV_OMIT_APPKIT_PAGED_TABLE
import AppKit
import ForeignViewsModules

/// AppKit reads synchronously. The worker is notified only when a missing
/// page enters the visible range or the one-page margin on either side.
@MainActor final class PagedTableControl: NSObject, NativeComponent, NSTableViewDataSource, NSTableViewDelegate {
    struct Options: Decodable {
        let columnSpec: String
        let total, pageSize, revision: Int
        var pageStart, pageToken, focusToken, revealToken, targetRow, retryToken: Int?
        var failed, header, alternating: Bool?
        var rowHeight: CGFloat?
    }
    struct State {
        let options: Options
        let columns: [TableColumn]
        let page: TableRecords?
    }

    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard (0...1_000_000).contains(options.total), (128...1024).contains(options.pageSize),
              (12...1024).contains(options.rowHeight ?? 28),
              (1...9_007_199_254_740_991).contains(options.revision),
              options.revision >= (previous?.options.revision ?? 1) else {
            throw WireError.invalid("invalid paged table extent")
        }
        let columns: [TableColumn]
        if let previous, previous.options.revision == options.revision {
            guard previous.options.total == options.total, previous.options.pageSize == options.pageSize,
                  previous.options.columnSpec == options.columnSpec else {
                throw WireError.invalid("reload before changing table shape")
            }
            columns = previous.columns
        } else {
            columns = try TableColumn.decode(options.columnSpec)
        }
        var page: TableRecords?
        if let start = options.pageStart {
            guard start >= 0, start < options.total, start % options.pageSize == 0,
                  let token = options.pageToken, (1...9_007_199_254_740_991).contains(token),
                  (options.failed == true) == (data == nil) else { throw WireError.invalid("invalid page response") }
            if let previous, previous.options.revision == options.revision, let last = previous.options.pageToken {
                guard token >= last, token != last || (previous.options.pageStart == start &&
                      previous.options.failed == options.failed && previous.page?.bytes == data) else {
                    throw WireError.invalid("conflicting page response")
                }
                if token == last { page = previous.page }
            }
            if let data, page == nil {
                guard data.count <= 4 * 1024 * 1024 else { throw WireError.invalid("oversized page") }
                let records = try TableRecords(data, columns: columns.count, searchable: false)
                guard records.keys.count == min(options.pageSize, options.total - start) else {
                    throw WireError.invalid("incomplete page")
                }
                page = records
            }
        } else if data != nil || options.pageToken != nil || options.failed != nil {
            throw WireError.invalid("missing page start")
        }
        return State(options: options, columns: columns, page: page)
    }

    let table = NSTableView()
    let scroll = NSScrollView()
    var view: NSView { scroll }
    private let context: NativeContext
    private var options: Options?
    private var columns: [TableColumn] = []
    private(set) var pages: [Int: TableRecords] = [:]
    private(set) var requested: Int?
    private(set) var failed = Set<Int>()
    private var pendingSelection: Int?
    private var pendingReveal: Int?
    private var scheduled = false
    private var applying = false

    init(context: NativeContext) {
        self.context = context
        super.init()
        table.delegate = self
        table.dataSource = self
        table.target = self
        table.doubleAction = #selector(activate(_:))
        table.allowsEmptySelection = true
        table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        table.allowsColumnReordering = false
        table.intercellSpacing = NSSize(width: 6, height: 1)
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.hasHorizontalScroller = true
        scroll.autohidesScrollers = true
        let clip = scroll.contentView
        clip.postsBoundsChangedNotifications = true
        clip.postsFrameChangedNotifications = true
        for event in [NSView.boundsDidChangeNotification, NSView.frameDidChangeNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(scheduleRefresh), name: event, object: clip)
        }
    }

    @objc private func scheduleRefresh() {
        guard !scheduled, options != nil else { return }
        scheduled = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.scheduled = false
            self.refresh()
        }
    }

    func refresh() {
        guard let o = options, context.isMounted, o.total > 0, table.visibleRect.height > 0 else { return }
        if let row = pendingReveal {
            pendingReveal = nil
            table.scrollRowToVisible(row)
        }
        let range = table.rows(in: table.visibleRect)
        guard range.location != NSNotFound, range.length > 0, range.location < o.total else { return }
        let first = range.location / o.pageSize
        let last = min(o.total - 1, NSMaxRange(range) - 1) / o.pageSize
        // Visible rows come first. During fast scrolling cancel a prefetch
        // before allowing it to delay an uncovered visible page.
        // Six 128-row pages cover at least 9,984 points of visible rows.
        var visible = Array((first...last).prefix(6))
        if let row = pendingSelection, visible.contains(row / o.pageSize) {
            visible.removeAll { $0 == row / o.pageSize }
            visible.insert(row / o.pageSize, at: 0)
        }
        let neighbors = [min(first + 6, last + 1), first - 1].filter { $0 >= 0 && $0 * o.pageSize < o.total }
        let window = (visible + neighbors).map { $0 * o.pageSize }
        let wanted = Set(window)
        for start in pages.keys where !wanted.contains(start) { pages[start] = nil }
        failed.formIntersection(wanted)
        let next = window.first { pages[$0] == nil && !failed.contains($0) }
        guard next != requested else { return }
        requested = next
        context.emit("onRequest", next ?? -1, revision: o.revision)
    }

    func update(_ next: State) {
        applying = true
        defer { applying = false }
        let old = options, o = next.options
        let reset = old?.revision != o.revision
        options = o
        if reset {
            pages.removeAll()
            failed.removeAll()
            requested = nil
            pendingSelection = nil
            pendingReveal = nil
            if columns != next.columns {
                columns = next.columns
                TableColumn.install(columns, in: table)
            }
        }
        if old == nil || old?.rowHeight != o.rowHeight { table.rowHeight = o.rowHeight ?? 28 }
        if o.header == false { table.headerView = nil }
        else if table.headerView == nil { table.headerView = NSTableHeaderView() }
        if old == nil || old?.alternating != o.alternating {
            table.usesAlternatingRowBackgroundColors = o.alternating ?? true
        }
        if reset {
            table.deselectAll(nil)
            table.reloadData()
            if o.total > 0 { pendingReveal = 0 }
        }
        if old?.retryToken != o.retryToken, !failed.isEmpty {
            let retry = failed
            failed.removeAll()
            for start in retry { reloadPage(start, o) }
        }
        if let start = o.pageStart, requested == start, o.pageToken != old?.pageToken {
            requested = nil
            if let page = next.page { pages[start] = page }
            else { failed.insert(start) }
            reloadPage(start, o)
            publishSelection()
        }
        if let row = o.targetRow, (0..<o.total).contains(row),
           reset || o.targetRow != old?.targetRow || o.revealToken != old?.revealToken {
            table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
            pendingReveal = row
            pendingSelection = row
            publishSelection()
        }
        if let focus = o.focusToken, focus != old?.focusToken {
            DispatchQueue.main.async { [weak self] in
                guard let self, self.context.isMounted else { return }
                self.table.window?.makeFirstResponder(self.table)
            }
        }
        scheduleRefresh()
    }

    private func reloadPage(_ start: Int, _ o: Options) {
        // A prefetched page often has no views at all. Include any retained
        // offscreen row views as well as the partially visible edge rows.
        let page = start..<min(o.total, start + o.pageSize)
        table.enumerateAvailableRowViews { [self] row, index in
            guard page.contains(index) else { return }
            for (col, spec) in columns.enumerated() {
                spec.update(value: cellText(index, col, o), in: row.view(atColumn: col))
            }
        }
    }

    private func page(_ row: Int) -> (TableRecords, Int)? {
        guard let o = options, (0..<o.total).contains(row), let page = pages[row - row % o.pageSize] else { return nil }
        return (page, row % o.pageSize)
    }

    func key(_ row: Int) -> String? {
        guard let (data, index) = page(row) else { return nil }
        return data.keys[index]
    }

    func numberOfRows(in tableView: NSTableView) -> Int { options?.total ?? 0 }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard let id = column?.identifier, let col = Int(id.rawValue.dropFirst()), columns.indices.contains(col),
              let o = options else { return nil }
        return columns[col].cell(in: tableView, id: id, value: cellText(row, col, o))
    }

    private func cellText(_ row: Int, _ col: Int, _ o: Options) -> String {
        if let (records, index) = page(row) { return records.cells[index * columns.count + col] }
        guard col == 0 else { return "" }
        return failed.contains(row - row % o.pageSize) ? "Unavailable" : "Loading…"
    }

    private func publishSelection() {
        guard let row = pendingSelection, let options, row == table.selectedRow, let id = key(row) else { return }
        pendingSelection = nil
        context.emit("onSelect", id, revision: options.revision)
    }

    func tableViewSelectionDidChange(_ note: Notification) {
        guard !applying, let options else { return }
        let row = table.selectedRow
        pendingSelection = row >= 0 ? row : nil
        if row < 0 { context.emit("onSelect", "", revision: options.revision) }
        publishSelection()
        scheduleRefresh()
    }
    @objc private func activate(_ sender: NSTableView) {
        guard let options, let id = key(sender.clickedRow) else { return }
        context.emit("onActivate", id, revision: options.revision)
    }
    func dismantle() {
        NotificationCenter.default.removeObserver(self)
        options = nil
        pages.removeAll()
        failed.removeAll()
        requested = nil
        table.target = nil
        table.delegate = nil
        table.dataSource = nil
        table.doubleAction = nil
    }
}
#endif
