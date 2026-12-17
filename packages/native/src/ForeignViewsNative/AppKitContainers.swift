import ForeignViewsModules
import AppKit

extension NSColor {
    convenience init(fvRGB rgb: Int) {
        self.init(srgbRed: CGFloat((rgb >> 16) & 255)/255,
                  green: CGFloat((rgb >> 8) & 255)/255, blue: CGFloat(rgb & 255)/255, alpha: 1)
    }
}

#if !FV_OMIT_APPKIT_STACK
@MainActor final class StackControl: NativeComponent {
    struct Options: Decodable {
        let vertical, accessibilityGroup: Bool?
        let spacing, padding, horizontalInset, verticalInset, radius: CGFloat?
        let align: String?
        let background: Int?
    }
    static var acceptsChildren: Bool { true }
    static func prepare(_ options: Options, data: Data?, previous: Options?) throws -> Options {
        let values = [options.spacing, options.padding, options.horizontalInset, options.verticalInset, options.radius]
        guard data == nil, values.allSatisfy({ (0...100_000).contains($0 ?? 0) }),
              ["fill","leading","trailing","center"].contains(options.align ?? "fill")
        else { throw WireError.invalid("invalid stack layout") }
        return options
    }

    let stack = NSStackView()
    var view: NSView { stack }
    private var fill = false
    private var grouped = false
    private var cross: [NSLayoutConstraint] = []

    init(context: NativeContext) {
        stack.distribution = .fill
        stack.detachesHiddenViews = false
        stack.wantsLayer = true
    }

    func update(_ options: Options) {
        let vertical = options.vertical == true
        if grouped != (options.accessibilityGroup == true) {
            grouped = options.accessibilityGroup == true
            stack.setAccessibilityRole(.group)
            stack.setAccessibilityElement(grouped)
        }
        stack.orientation = vertical ? .vertical : .horizontal
        stack.spacing = options.spacing ?? 0
        let x = options.horizontalInset ?? options.padding ?? 0
        let y = options.verticalInset ?? options.padding ?? 0
        stack.edgeInsets = NSEdgeInsets(top: y, left: x, bottom: y, right: x)
        let align = options.align ?? (vertical ? "fill" : "center")
        fill = align == "fill"
        switch align {
        case "center": stack.alignment = vertical ? .centerX : .centerY
        case "trailing": stack.alignment = vertical ? .trailing : .bottom
        default: stack.alignment = vertical ? .leading : .top
        }
        stack.layer?.backgroundColor = options.background.map { NSColor(fvRGB: $0).cgColor }
        stack.layer?.cornerRadius = options.radius ?? 0
        updateFill()
    }

    private func updateFill() {
        NSLayoutConstraint.deactivate(cross)
        cross = []
        guard fill else { return }
        let insets = stack.edgeInsets
        cross = stack.arrangedSubviews.map { child in
            let c = stack.orientation == .vertical
                ? child.widthAnchor.constraint(equalTo: stack.widthAnchor, constant: -insets.left - insets.right)
                : child.heightAnchor.constraint(equalTo: stack.heightAnchor, constant: -insets.top - insets.bottom)
            c.priority = .init(950)
            return c
        }
        NSLayoutConstraint.activate(cross)
    }

    func setChildren(_ children: [NSView]) {
        let keep = Set(children.map(ObjectIdentifier.init))
        for child in stack.arrangedSubviews where !keep.contains(ObjectIdentifier(child)) {
            child.removeFromSuperview()
        }
        for (index, child) in children.enumerated() {
            if index < stack.arrangedSubviews.count && stack.arrangedSubviews[index] === child { continue }
            child.translatesAutoresizingMaskIntoConstraints = false
            stack.insertArrangedSubview(child, at: index)
        }
        updateFill()
    }
    func dismantle() { NSLayoutConstraint.deactivate(cross) }
}
#endif

#if !FV_OMIT_APPKIT_SPLIT
@MainActor final class SplitControl: NativeComponent {
    struct Options: Decodable { let vertical: Bool?; let position: CGFloat? }
    private final class Split: NSSplitView {
        var pending: CGFloat?
        override func layout() {
            super.layout()
            if let position = pending, arrangedSubviews.count >= 2, bounds.width > 0, bounds.height > 0 {
                pending = nil
                setPosition(position, ofDividerAt: 0)
            }
        }
    }
    private let split = Split()
    private var lastPosition: CGFloat?
    var view: NSView { split }
    static var acceptsChildren: Bool { true }
    init(context: NativeContext) { split.dividerStyle = .thin }
    func update(_ options: Options) {
        split.isVertical = options.vertical ?? true
        if lastPosition != options.position {
            split.pending = options.position
            lastPosition = options.position
            split.needsLayout = true
        }
    }
    func setChildren(_ children: [NSView]) {
        let keep = Set(children.map(ObjectIdentifier.init))
        for view in split.arrangedSubviews where !keep.contains(ObjectIdentifier(view)) { view.removeFromSuperview() }
        for (index, child) in children.enumerated() {
            if index < split.arrangedSubviews.count && split.arrangedSubviews[index] === child { continue }
            child.translatesAutoresizingMaskIntoConstraints = false
            split.insertArrangedSubview(child, at: index)
        }
        if children.count > 1 {
            split.setHoldingPriority(.init(260), forSubviewAt: 0)
            split.setHoldingPriority(.init(240), forSubviewAt: 1)
        }
    }
}
#endif

#if !FV_OMIT_APPKIT_SPACER
@MainActor final class SpacerControl: NativeComponent {
    struct Options: Decodable {}
    let view = NSView()
    init(context: NativeContext) {}
    func update(_ options: Options) {}
}
#endif

#if !FV_OMIT_APPKIT_DIVIDER
@MainActor final class DividerControl: NativeComponent {
    struct Options: Decodable { let vertical: Bool? }
    let view = NSView()
    private var rule: NSLayoutConstraint?
    init(context: NativeContext) {
        view.wantsLayer = true
        view.layer?.backgroundColor = NSColor.separatorColor.cgColor
    }
    func update(_ options: Options) {
        rule?.isActive = false
        let axis = options.vertical == true ? view.widthAnchor : view.heightAnchor
        rule = axis.constraint(equalToConstant: 1)
        rule?.isActive = true
    }
}
#endif
