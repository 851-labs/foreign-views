#if !FV_OMIT_SUMMARY_LIST
import AppKit

private extension NSColor {
    static func summaryRGB(_ rgb: Int) -> NSColor {
        NSColor(srgbRed: CGFloat(rgb >> 16 & 255) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
                blue: CGFloat(rgb & 255) / 255, alpha: 1)
    }
}

@MainActor final class SummaryRow: NSTableRowView {
    static let key = NSUserInterfaceItemIdentifier("fv.summary-row")

    override func drawSelection(in dirtyRect: NSRect) {
        NSColor.controlAccentColor.setFill()
        let rect = NSRect(x: 10, y: 0, width: max(0, bounds.width - 20), height: bounds.height - 1)
        NSBezierPath(roundedRect: rect, xRadius: 8, yRadius: 8).fill()
    }

    override var isSelected: Bool {
        didSet {
            // AppKit sets selection before installing any cells on a reused row.
            if numberOfColumns > 0 { (view(atColumn: 0) as? SummaryCell)?.highlight(isSelected) }
            needsDisplay = true
        }
    }
}

/// One accessible cell per record. Its labels never own a record or a row
/// number. Reuse updates the complete presentation, including the AX value.
@MainActor final class SummaryCell: NSTableCellView {
    static let key = NSUserInterfaceItemIdentifier("fv.summary")
    var showMenu: (() -> Bool)?
    private let titleLabel = NSTextField(labelWithString: "")
    private let subtitleLabel = NSTextField(labelWithString: "")
    private let detailLabel = NSTextField(labelWithString: "")
    private let trailingLabel = NSTextField(labelWithString: "")
    private let dot = NSView()
    private let flag = NSImageView()
    private let rule = NSView()
    private var last = false
    private var open: (() -> Bool)?

    override var isFlipped: Bool { true }
    override func accessibilityPerformShowMenu() -> Bool { showMenu?() ?? false }
    override func accessibilityPerformPress() -> Bool { open?() ?? false }

    override init(frame: NSRect) {
        super.init(frame: frame)
        identifier = Self.key
        setAccessibilityElement(true)
        setAccessibilityRole(.cell)
        for label in [titleLabel, subtitleLabel, detailLabel, trailingLabel] {
            label.maximumNumberOfLines = 1
            label.lineBreakMode = .byTruncatingTail
            label.font = label === titleLabel ? .systemFont(ofSize: 13, weight: .semibold) : .systemFont(ofSize: 11)
            label.setAccessibilityElement(false)
            addSubview(label)
        }
        trailingLabel.alignment = .right
        detailLabel.alignment = .right
        dot.wantsLayer = true
        dot.layer?.cornerRadius = 4
        rule.wantsLayer = true
        flag.image = NSImage(systemSymbolName: "flag.fill", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 11, weight: .regular))
        for view in [dot, flag, rule] {
            view.setAccessibilityElement(false)
            addSubview(view)
        }
    }

    // Cells are built programmatically. Decline an archive without crashing its host.
    required init?(coder: NSCoder) { return nil }

    func show(_ record: SummaryRecord, mark: SummaryMark?, selected: Bool, last: Bool, open: @escaping () -> Bool) {
        self.last = last
        self.open = open
        titleLabel.attributedStringValue = NSAttributedString(string: record.title, attributes: [.kern: 0.2])
        subtitleLabel.stringValue = record.subtitle
        detailLabel.stringValue = record.detail ?? ""
        trailingLabel.stringValue = record.trailing ?? ""
        updateMark(mark, selected: selected)
        needsLayout = true
    }

    func updateMark(_ mark: SummaryMark?, selected: Bool) {
        dot.isHidden = mark?.unread != true
        flag.isHidden = mark?.flag == nil
        flag.contentTintColor = mark?.flag.map(NSColor.summaryRGB)
        let status = (dot.isHidden ? "" : "Unread, ") + (flag.isHidden ? "" : "Flagged, ")
        let description = status + [titleLabel, subtitleLabel, detailLabel, trailingLabel].map(\.stringValue).filter { !$0.isEmpty }.joined(separator: ", ")
        setAccessibilityLabel(description)
        setAccessibilityValue(description)
        highlight(selected)
        needsLayout = true
    }

    func highlight(_ selected: Bool) {
        titleLabel.textColor = selected ? .white : .labelColor
        subtitleLabel.textColor = titleLabel.textColor
        detailLabel.textColor = selected ? .white.withAlphaComponent(0.85) : .secondaryLabelColor
        trailingLabel.textColor = detailLabel.textColor
        dot.layer?.backgroundColor = (selected ? NSColor.white : .controlAccentColor).cgColor
        rule.isHidden = last || selected
    }

    override func prepareForReuse() {
        super.prepareForReuse()
        open = nil
        showMenu = nil
    }

    override func layout() {
        super.layout()
        rule.layer?.backgroundColor = NSColor.separatorColor.cgColor
        let trailing = max(38, bounds.width - 18)
        // Include the cell's horizontal insets, even before its first layout.
        func width(_ field: NSTextField) -> CGFloat {
            ceil((field.stringValue as NSString).size(withAttributes: [.font: field.font!]).width) + 6
        }
        let trailingWidth = min(width(trailingLabel), max(0, trailing - 38))
        let detailLabelWidth = min(width(detailLabel), max(0, trailing - trailingWidth - 72))
        trailingLabel.frame = NSRect(x: trailing - trailingWidth, y: 10, width: trailingWidth, height: 16)
        detailLabel.frame = NSRect(x: trailingLabel.frame.minX - 4 - detailLabelWidth, y: 10, width: detailLabelWidth, height: 16)
        titleLabel.frame = NSRect(x: 36, y: 8, width: max(0, detailLabel.frame.minX - 41), height: 18)
        subtitleLabel.frame = NSRect(x: 36, y: 26.5, width: trailing - 36, height: 16)
        dot.frame = NSRect(x: 21, y: 12, width: 8, height: 8)
        flag.frame = NSRect(x: 18, y: dot.isHidden ? 11 : 24, width: 14, height: 14)
        rule.frame = NSRect(x: 38, y: 79, width: max(0, trailing - 40), height: 1)
    }
}
#endif
