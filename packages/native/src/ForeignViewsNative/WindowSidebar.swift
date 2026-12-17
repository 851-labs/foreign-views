#if !FV_OMIT_NAVIGATION
import AppKit

/// A native source list. Row objects have stable identity even if the app
/// changes a badge or inserts another row above the current selection.
@MainActor final class WindowSidebar: NSViewController, NSOutlineViewDataSource, NSOutlineViewDelegate {
    private final class Row: NSObject {
        let node: Element
        let heading: Bool
        var children: [Row] = []
        weak var parent: Row?
        var expanded: Bool
        @MainActor init(_ node: Element) {
            self.node = node
            heading = node.kind == .sidebarSection
            expanded = node.props.defaultExpanded ?? heading
        }
    }
    private var roots: [Row] = []
    private var rows: [UInt32: Row] = [:]
    private var selection: UInt32?
    private var syncing = false
    private let outline = Outline()
    private let footer = WindowContent()
    private var footerHeight: NSLayoutConstraint!
    private weak var sidebar: Element?
    var createMenu: (String) -> NSMenu = NSMenu.init(title:)

    override func loadView() {
        let scroll = NSScrollView(frame: NSRect(x: 0, y: 0, width: 190, height: 600))
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.automaticallyAdjustsContentInsets = true

        let column = NSTableColumn(identifier: .init("Source"))
        column.resizingMask = .autoresizingMask
        column.width = scroll.contentSize.width
        outline.addTableColumn(column)
        outline.outlineTableColumn = column
        outline.style = .sourceList
        outline.headerView = nil
        outline.autoresizesOutlineColumn = false
        outline.indentationPerLevel = 12
        outline.rowHeight = 30
        outline.intercellSpacing = .init(width: 0, height: 2)
        outline.floatsGroupRows = false
        outline.allowsMultipleSelection = false
        outline.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        outline.frame = scroll.contentView.bounds
        outline.autoresizingMask = [.width]
        outline.delegate = self
        outline.dataSource = self
        outline.rowMenu = { [weak self] row in self?.makeMenu(for: row) }
        scroll.documentView = outline
        view = NSView(frame: scroll.frame)
        scroll.translatesAutoresizingMaskIntoConstraints = false
        footer.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(scroll)
        view.addSubview(footer)
        footerHeight = footer.heightAnchor.constraint(equalToConstant: 0)
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: view.topAnchor),
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            scroll.bottomAnchor.constraint(equalTo: footer.topAnchor),
            footer.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            footer.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            footer.bottomAnchor.constraint(equalTo: view.bottomAnchor), footerHeight,
        ])
    }

    private final class Outline: NSOutlineView {
        var rowMenu: ((Int) -> NSMenu?)?

        override func menu(for event: NSEvent) -> NSMenu? {
            let hit = row(at: convert(event.locationInWindow, from: nil))
            return hit >= 0 ? rowMenu?(hit) : nil
        }

        override func keyDown(with event: NSEvent) {
            let mods = event.modifierFlags.intersection([.command, .control, .option, .shift])
            if event.keyCode == 109, mods == .shift, selectedRow >= 0,
               let menu = rowMenu?(selectedRow) { // Shift-F10
                let rect = rect(ofRow: selectedRow)
                menu.popUp(positioning: nil, at: NSPoint(x: rect.midX, y: rect.midY), in: self)
                return
            }
            super.keyDown(with: event)
        }
    }

    // The same commands are available through VoiceOver's Show Menu action.
    private final class SourceRow: NSTableRowView {
        var showMenu: (() -> Bool)?
        override func prepareForReuse() {
            super.prepareForReuse()
            showMenu = nil
        }
        override func accessibilityPerformShowMenu() -> Bool { showMenu?() ?? false }
    }

    func outlineView(_ view: NSOutlineView, rowViewForItem value: Any) -> NSTableRowView? {
        guard let entry = value as? Row, !entry.heading else { return nil }
        let key = NSUserInterfaceItemIdentifier("SourceRow")
        let cell = view.makeView(withIdentifier: key, owner: self) as? SourceRow ?? SourceRow()
        cell.identifier = key
        cell.showMenu = { [weak self, weak cell] in
            guard let self, let cell else { return false }
            let row = outline.row(for: cell)
            guard row >= 0, (outline.item(atRow: row) as? Row) === entry,
                  let menu = makeMenu(for: row) else { return false }
            let rect = outline.rect(ofRow: row)
            return menu.popUp(positioning: nil, at: NSPoint(x: rect.midX, y: rect.midY), in: outline)
        }
        return cell
    }

    func makeMenu(for row: Int) -> NSMenu? {
        guard row >= 0, row < outline.numberOfRows,
              let item = outline.item(atRow: row) as? Row, enabled(item),
              let menu = item.node.children.first(where: { $0.kind == .menu && $0.props.hidden != true }) else { return nil }
        var parents: [Element] = []
        if let sidebar { parents.append(sidebar) }
        var ancestor: Row? = item
        while let cursor = ancestor { parents.append(cursor.node); ancestor = cursor.parent }
        let result = WindowCommands.menu(menu, parents: parents, create: createMenu)
        return result.items.isEmpty ? nil : result
    }

    private func enabled(_ row: Row) -> Bool {
        guard sidebar?.props.disabled != true, row.node.live, row.node.props.disabled != true else { return false }
        return row.parent.map(enabled) ?? true
    }

    func update(_ node: Element) {
        _ = view
        sidebar = node
        syncing = true
        defer { syncing = false }
        let bottom = node.children.first { $0.kind == .sidebarFooter && $0.props.hidden != true }
        footer.install(bottom?.children.first?.inPane(self))
        footerHeight.constant = bottom.map { $0.props.height ?? 48 } ?? 0
        var next: [UInt32: Row] = [:]
        var selected: Row?
        var structureChanged = false
        func outlineRows(_ children: [Element], parent: Row?) -> [Row] {
            var output: [Row] = []
            for child in children where (child.kind == .sidebarSection || child.kind == .sidebarItem) && child.props.hidden != true {
                let item = rows[child.id] ?? Row(child)
                next[child.id] = item
                if child.props.selected == true && !item.heading && selected == nil { selected = item }
                item.parent = parent
                if let expanded = child.props.expanded { item.expanded = expanded }
                let nested = outlineRows(child.children, parent: item)
                if nested != item.children { structureChanged = true; item.children = nested }
                output.append(item)
            }
            return output
        }
        let proposed = outlineRows(node.children, parent: nil)
        structureChanged = structureChanged || roots != proposed
        roots = proposed
        rows = next
        if structureChanged { outline.reloadData() }
        let reveal = selection != selected?.node.id
        selection = selected?.node.id
        if reveal {
            var cursor = selected?.parent
            while let item = cursor {
                if item.node.props.expanded == nil { item.expanded = true }
                cursor = item.parent
            }
        }
        func disclose(_ item: Row) {
            guard !item.children.isEmpty else { return }
            if item.expanded {
                if !outline.isItemExpanded(item) { outline.expandItem(item) }
                for child in item.children { disclose(child) }
            } else if outline.isItemExpanded(item) { outline.collapseItem(item) }
        }
        for root in roots { disclose(root) }
        let index = selected.map { outline.row(forItem: $0) } ?? -1
        if index >= 0 {
            if outline.selectedRow != index { outline.selectRowIndexes(IndexSet(integer: index), byExtendingSelection: false) }
            if reveal { outline.scrollRowToVisible(index) }
        } else if outline.selectedRow >= 0 { outline.deselectAll(nil) }
        // Patch rendered cells in place. No reloadData or scroll reset on a count change.
        if !structureChanged {
            let range = outline.rows(in: outline.visibleRect)
            for row in range.location..<NSMaxRange(range) {
                if let cell = outline.view(atColumn: 0, row: row, makeIfNecessary: false) as? Cell,
                   let item = outline.item(atRow: row) as? Row { update(cell, for: item) }
            }
        }
    }

    func outlineView(_ view: NSOutlineView, numberOfChildrenOfItem item: Any?) -> Int {
        (item as? Row)?.children.count ?? roots.count
    }
    func outlineView(_ view: NSOutlineView, child index: Int, ofItem item: Any?) -> Any {
        ((item as? Row)?.children ?? roots)[index]
    }
    func outlineView(_ view: NSOutlineView, isItemExpandable item: Any) -> Bool {
        (item as? Row)?.children.isEmpty == false
    }
    func outlineView(_ view: NSOutlineView, isGroupItem item: Any) -> Bool {
        (item as? Row)?.heading == true
    }
    func outlineView(_ view: NSOutlineView, shouldSelectItem item: Any) -> Bool {
        guard let row = item as? Row else { return false }
        return !row.heading && enabled(row)
    }
    func outlineViewSelectionDidChange(_ notification: Notification) {
        guard !syncing, outline.selectedRow >= 0,
              let row = outline.item(atRow: outline.selectedRow) as? Row, enabled(row),
              !row.heading, row.node.id != selection else { return }
        selection = row.node.id
        row.node.emit(.press)
    }

    func outlineViewItemDidExpand(_ notification: Notification) { disclose(notification, expanded: true) }
    func outlineViewItemDidCollapse(_ notification: Notification) { disclose(notification, expanded: false) }
    private func disclose(_ notification: Notification, expanded: Bool) {
        guard !syncing, let row = notification.userInfo?["NSObject"] as? Row, row.node.live else { return }
        row.expanded = expanded
        if row.node.props.expanded != nil { row.node.props.expanded = expanded }
        row.node.emit(.toggle, expanded ? 1 : 0)
        if expanded, let selection, let selected = rows[selection] {
            let index = outline.row(forItem: selected)
            if index >= 0 { outline.selectRowIndexes(IndexSet(integer: index), byExtendingSelection: false) }
        }
    }

    func outlineView(_ view: NSOutlineView, viewFor tableColumn: NSTableColumn?, item: Any) -> NSView? {
        guard let item = item as? Row else { return nil }
        let key = NSUserInterfaceItemIdentifier(item.heading ? "Section" : "Entry")
        let cell = view.makeView(withIdentifier: key, owner: self) as? Cell ?? Cell(heading: item.heading)
        cell.identifier = key
        update(cell, for: item)
        return cell
    }

    private func update(_ cell: Cell, for row: Row) {
        let p = row.node.props
        cell.textField?.stringValue = p.title ?? p.label ?? ""
        cell.count.stringValue = p.badge ?? ""
        cell.imageView?.image = WindowCommands.image(row.node)
        cell.toolTip = p.help
        cell.alphaValue = enabled(row) ? (p.opacity ?? 1) : 0.45
        cell.setAccessibilityLabel(p.accessible ?? p.label)
    }

    private final class Cell: NSTableCellView {
        let count = NSTextField(labelWithString: "")

        init(heading: Bool) {
            super.init(frame: .zero)
            let name = NSTextField(labelWithString: "")
            name.font = heading ? .systemFont(ofSize: 11.5, weight: .semibold) : .systemFont(ofSize: 13)
            name.textColor = heading ? .secondaryLabelColor : .labelColor
            name.lineBreakMode = .byTruncatingTail
            name.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
            count.font = .systemFont(ofSize: 11.5, weight: .semibold)
            count.textColor = .secondaryLabelColor
            count.alignment = .right
            count.setContentCompressionResistancePriority(.required, for: .horizontal)
            for field in [name, count] {
                field.translatesAutoresizingMaskIntoConstraints = false
                addSubview(field)
                field.centerYAnchor.constraint(equalTo: centerYAnchor).isActive = true
            }
            textField = name
            NSLayoutConstraint.activate([
                count.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
                name.trailingAnchor.constraint(lessThanOrEqualTo: count.leadingAnchor, constant: -5),
            ])
            if heading {
                name.leadingAnchor.constraint(equalTo: leadingAnchor).isActive = true
            } else {
                let icon = NSImageView()
                icon.translatesAutoresizingMaskIntoConstraints = false
                icon.symbolConfiguration = .init(pointSize: 15, weight: .regular)
                icon.contentTintColor = .controlAccentColor
                icon.setAccessibilityElement(false)
                addSubview(icon)
                imageView = icon
                NSLayoutConstraint.activate([
                    icon.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 10),
                    icon.centerYAnchor.constraint(equalTo: centerYAnchor),
                    icon.widthAnchor.constraint(equalToConstant: 20),
                    icon.heightAnchor.constraint(equalToConstant: 21),
                    name.leadingAnchor.constraint(equalTo: icon.trailingAnchor, constant: 7),
                ])
            }
        }
        required init?(coder: NSCoder) { nil }
    }
}
#endif
