import AppKit

extension NSColor {
    static func mail(_ rgb: Int) -> NSColor {
        NSColor(srgbRed: CGFloat(rgb >> 16 & 255) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
                blue: CGFloat(rgb & 255) / 255, alpha: 1)
    }
}

@MainActor final class MessageRow: NSTableRowView {
    static let key = NSUserInterfaceItemIdentifier("message-row")

    override func drawSelection(in dirtyRect: NSRect) {
        NSColor.mail(0x0091ff).setFill()
        let rect = NSRect(x: 10, y: 0, width: max(0, bounds.width - 20), height: bounds.height - 1)
        NSBezierPath(roundedRect: rect, xRadius: 8, yRadius: 8).fill()
    }

    override var isSelected: Bool {
        didSet {
            // AppKit sets selection before installing any cells on a reused row.
            if numberOfColumns > 0 { (view(atColumn: 0) as? MessageCell)?.highlight(isSelected) }
            needsDisplay = true
        }
    }
}

/// One accessible cell per message. Its labels never own a message or a row
/// number. Reuse updates the complete presentation, including the AX value.
@MainActor final class MessageCell: NSTableCellView {
    static let key = NSUserInterfaceItemIdentifier("message")
    private(set) var messageID = 0
    private let sender = NSTextField(labelWithString: "")
    private let subject = NSTextField(labelWithString: "")
    private let box = NSTextField(labelWithString: "")
    private let date = NSTextField(labelWithString: "")
    private let dot = NSView()
    private let flag = NSImageView()
    private let rule = NSView()
    private var last = false
    private var open: (() -> Bool)?

    override var isFlipped: Bool { true }
    override func accessibilityPerformPress() -> Bool { open?() ?? false }

    override init(frame: NSRect) {
        super.init(frame: frame)
        identifier = Self.key
        setAccessibilityElement(true)
        setAccessibilityRole(.cell)
        for label in [sender, subject, box, date] {
            label.maximumNumberOfLines = 1
            label.lineBreakMode = .byTruncatingTail
            label.font = label === sender ? .systemFont(ofSize: 13, weight: .semibold) : .systemFont(ofSize: 11)
            label.setAccessibilityElement(false)
            addSubview(label)
        }
        date.alignment = .right
        box.alignment = .right
        dot.wantsLayer = true
        dot.layer?.cornerRadius = 4
        rule.wantsLayer = true
        rule.layer?.backgroundColor = NSColor.mail(0x3d3d42).cgColor
        flag.image = NSImage(systemSymbolName: "flag.fill", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 11, weight: .regular))
        for view in [dot, flag, rule] {
            view.setAccessibilityElement(false)
            addSubview(view)
        }
    }

    required init?(coder: NSCoder) { fatalError("No nib") }

    func show(_ message: MailRecord, mark: MailMark?, selected: Bool, last: Bool, open: @escaping () -> Bool) {
        messageID = message.id
        self.last = last
        self.open = open
        sender.attributedStringValue = NSAttributedString(string: message.sender, attributes: [.kern: 0.2])
        subject.stringValue = message.subject
        box.stringValue = "\(message.folder) - \(message.account)"
        date.stringValue = message.date
        updateMark(mark, selected: selected)
        needsLayout = true
    }

    func updateMark(_ mark: MailMark?, selected: Bool) {
        dot.isHidden = mark?.unread != true
        flag.isHidden = mark?.flag == nil
        flag.contentTintColor = mark?.flag.map(NSColor.mail)
        let status = (dot.isHidden ? "" : "Unread, ") + (flag.isHidden ? "" : "Flagged, ")
        let description = status + [sender, subject, box, date].map(\.stringValue).joined(separator: ", ")
        setAccessibilityLabel(description)
        setAccessibilityValue(description)
        highlight(selected)
        needsLayout = true
    }

    func highlight(_ selected: Bool) {
        sender.textColor = selected ? .white : .mail(0xddddde)
        subject.textColor = sender.textColor
        box.textColor = .mail(selected ? 0xd0eaff : 0x9c9c9e)
        date.textColor = box.textColor
        dot.layer?.backgroundColor = (selected ? NSColor.white : .mail(0x0091ff)).cgColor
        rule.isHidden = last || selected
    }

    override func prepareForReuse() {
        super.prepareForReuse()
        open = nil
        messageID = 0
    }

    override func layout() {
        super.layout()
        // The reference SwiftUI row is 380 points wide inside a 400-point column.
        let trailing = max(38, bounds.width - 18)
        // Include the cell's horizontal insets, even before its first layout.
        func width(_ field: NSTextField) -> CGFloat {
            ceil((field.stringValue as NSString).size(withAttributes: [.font: field.font!]).width) + 6
        }
        let dateWidth = min(width(date), max(0, trailing - 38))
        let boxWidth = min(width(box), max(0, trailing - dateWidth - 72))
        date.frame = NSRect(x: trailing - dateWidth, y: 10, width: dateWidth, height: 16)
        box.frame = NSRect(x: date.frame.minX - 4 - boxWidth, y: 10, width: boxWidth, height: 16)
        sender.frame = NSRect(x: 36, y: 8, width: max(0, box.frame.minX - 41), height: 18)
        subject.frame = NSRect(x: 36, y: 26.5, width: trailing - 36, height: 16)
        dot.frame = NSRect(x: 21, y: 12, width: 8, height: 8)
        flag.frame = NSRect(x: 18, y: dot.isHidden ? 11 : 24, width: 14, height: 14)
        rule.frame = NSRect(x: 38, y: 79, width: max(0, trailing - 40), height: 1)
    }
}
