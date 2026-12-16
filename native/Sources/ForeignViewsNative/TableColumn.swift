#if !FV_OMIT_APPKIT_TABLE || !FV_OMIT_APPKIT_PAGED_TABLE
import AppKit

/// Semantic colors add meaning to log levels, but an emphasized selection
/// needs the system's contrasting foreground. Re-evaluate it on cell reuse.
@MainActor private final class ValueCell: NSTableCellView {
    var normalColor: NSColor = .labelColor { didSet { updateColor() } }
    override var backgroundStyle: NSView.BackgroundStyle { didSet { updateColor() } }
    private func updateColor() {
        textField?.textColor = backgroundStyle == .emphasized ? .alternateSelectedControlTextColor : normalColor
    }
}

struct TableColumn: Decodable, Equatable {
    let title: String
    let width: CGFloat
    let minWidth: CGFloat?
    let mono, secondary, bold: Bool?
    let colors: [String: Int]?
}

extension TableColumn {
    static func decode(_ spec: String) throws -> [TableColumn] {
        let columns = try JSONDecoder().decode([TableColumn].self, from: Data(spec.utf8))
        guard (1...64).contains(columns.count), columns.allSatisfy({ column in
            let minimum = column.minWidth ?? 24
            return minimum >= 1 && column.width >= minimum && column.width <= 100_000
        }) else { throw WireError.invalid("invalid columns") }
        return columns
    }

    @MainActor static func install(_ columns: [TableColumn], in table: NSTableView) {
        for column in table.tableColumns { table.removeTableColumn(column) }
        for (n, spec) in columns.enumerated() {
            let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("c" + String(n)))
            column.title = spec.title
            column.minWidth = spec.minWidth ?? 24
            column.width = spec.width
            table.addTableColumn(column)
        }
    }

    @MainActor func cell(in tableView: NSTableView, id: NSUserInterfaceItemIdentifier,
                         value: String, reuse: Bool = true, created: () -> Void = {}) -> NSTableCellView {
        let cell: ValueCell
        if reuse, let old = tableView.makeView(withIdentifier: id, owner: nil) as? ValueCell {
            cell = old
        } else {
            cell = ValueCell()
            if reuse { cell.identifier = id }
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
            created()
        }
        update(value: value, in: cell)
        return cell
    }

    @MainActor func update(value: String, in view: Any?) {
        guard let cell = view as? ValueCell, let field = cell.textField else { return }
        let weight: NSFont.Weight = self.bold == true ? .semibold : .regular
        field.font = self.mono == true ? .monospacedSystemFont(ofSize: 12, weight: weight) : .systemFont(ofSize: 13, weight: weight)
        field.stringValue = value
        cell.normalColor = self.colors?[value].map(NSColor.init(fvRGB:)) ?? (self.secondary == true ? .secondaryLabelColor : .labelColor)
    }
}
#endif
