import ForeignViewsModules
import AppKit

private func size(_ proposed: CGFloat?, _ fallback: CGFloat = 13) -> CGFloat {
    min(512, max(1, proposed ?? fallback))
}

@MainActor final class LabelControl: NativeComponent {
    struct Options: Decodable {
        let text: String
        let size: CGFloat?
        let weight: String?
        let secondary, mono, truncate: Bool?
        let color, lines: Int?
    }
    private let label = NSTextField(labelWithString: "")
    var view: NSView { label }
    init(context: NativeContext) {}
    func update(_ options: Options) {
        let weight: NSFont.Weight = switch options.weight {
        case "medium": .medium
        case "semibold": .semibold
        case "bold": .bold
        case "heavy": .heavy
        default: .regular
        }
        let points = size(options.size)
        label.font = options.mono == true ? .monospacedSystemFont(ofSize: points, weight: weight)
            : .systemFont(ofSize: points, weight: weight)
        label.maximumNumberOfLines = max(0, options.lines ?? 1)
        label.lineBreakMode = options.truncate == true || label.maximumNumberOfLines == 1 ? .byTruncatingTail : .byWordWrapping
        label.textColor = options.color.map(NSColor.init(fvRGB:)) ?? (options.secondary == true ? .secondaryLabelColor : .labelColor)
        label.stringValue = options.text
        label.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    }
}

@MainActor final class SymbolControl: NativeComponent {
    struct Options: Decodable { let icon: String; let size: CGFloat?; let color: Int? }
    private let image = NSImageView()
    var view: NSView { image }
    init(context: NativeContext) {}
    func update(_ options: Options) {
        image.image = NSImage(systemSymbolName: options.icon, accessibilityDescription: nil)
        image.symbolConfiguration = NSImage.SymbolConfiguration(pointSize: size(options.size, 16), weight: .medium)
        image.contentTintColor = options.color.map(NSColor.init(fvRGB:))
    }
}

@MainActor final class ButtonControl: NSObject, NativeComponent {
    struct Options: Decodable {
        let title: String
        let symbol, shortcut: String?
        let prominent, borderless: Bool?
    }
    private let button = NSButton()
    private let context: NativeContext
    var view: NSView { button }
    init(context: NativeContext) {
        self.context = context
        super.init()
        button.target = self
        button.action = #selector(performAction)
    }
    func update(_ options: Options) {
        button.title = options.title
        button.bezelStyle = .push
        button.isBordered = options.borderless != true
        button.image = options.symbol.flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
        button.imagePosition = button.image == nil ? .noImage : (options.title.isEmpty ? .imageOnly : .imageLeading)
        button.bezelColor = options.prominent == true ? .controlAccentColor : nil
        button.keyEquivalent = options.shortcut ?? ""
        button.keyEquivalentModifierMask = [.command]
    }
    @objc func performAction() { context.emit("onPress") }
    func dismantle() { button.target = nil; button.action = nil }
}

@MainActor final class SegmentsControl: NSObject, NativeComponent {
    struct Options: Decodable { let labels: String; let selected: Int }
    struct State { let labels: [String]; let selected: Int }
    private let control = NSSegmentedControl()
    private let context: NativeContext
    var view: NSView { control }
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        let labels = try JSONDecoder().decode([String].self, from: Data(options.labels.utf8))
        guard data == nil, labels.count <= 64, labels.indices.contains(options.selected)
        else { throw WireError.invalid("invalid segments") }
        return State(labels: labels, selected: options.selected)
    }
    init(context: NativeContext) {
        self.context = context
        super.init()
        control.trackingMode = .selectOne
        control.target = self
        control.action = #selector(changed)
    }
    func update(_ state: State) {
        if control.segmentCount != state.labels.count { control.segmentCount = state.labels.count }
        for (index, label) in state.labels.enumerated() {
            if control.label(forSegment: index) != label { control.setLabel(label, forSegment: index) }
        }
        control.selectedSegment = state.selected
    }
    @objc private func changed() { context.emit("onChange", control.selectedSegment) }
    func dismantle() { control.target = nil; control.action = nil }
}

@MainActor final class OpenControl: NSObject, NativeComponent {
    struct Options: Decodable { let title: String; let symbol, shortcut: String? }
    private let button = NSButton()
    private let context: NativeContext
    private var sheet: NSOpenPanel?
    var view: NSView { button }
    init(context: NativeContext) {
        self.context = context
        super.init()
        button.target = self
        button.action = #selector(choose)
        button.bezelStyle = .push
    }
    func update(_ options: Options) {
        button.title = options.title
        button.image = options.symbol.flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
        button.imagePosition = button.image == nil ? .noImage : .imageLeading
        button.keyEquivalent = options.shortcut ?? ""
        button.keyEquivalentModifierMask = [.command]
    }
    @objc func choose() {
        guard let window = button.window, sheet == nil else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        sheet = panel
        panel.beginSheetModal(for: window) { [weak self] result in
            guard let self else { return }
            defer { self.sheet = nil }
            if result == .OK, let url = self.sheet?.url, url.isFileURL {
                self.context.emit("onOpen", url.path)
            }
        }
    }
    func dismantle() { sheet?.cancel(nil); sheet = nil; button.action = nil; button.target = nil }
}

@MainActor final class SearchControl: NSObject, NativeComponent, NSSearchFieldDelegate {
    struct Options: Decodable { let placeholder, value: String?; let focusToken: Int? }
    let field = NSSearchField()
    var view: NSView { field }
    private let context: NativeContext
    private var token: Int?
    private var last: String?
    init(context: NativeContext) {
        self.context = context
        super.init()
        field.delegate = self
        field.target = self
        field.action = #selector(submit)
        field.sendsSearchStringImmediately = false
        field.sendsWholeSearchString = true
    }
    func update(_ options: Options) {
        field.placeholderString = options.placeholder
        if let text = options.value, text != last && field.stringValue != text { field.stringValue = text }
        last = options.value
        if let t = options.focusToken, token != t {
            token = t
            DispatchQueue.main.async { [weak self] in
                guard let self, self.context.isMounted else { return }
                self.field.window?.makeFirstResponder(self.field)
            }
        }
    }
    func controlTextDidChange(_ notification: Notification) { context.emit("onChange", field.stringValue) }
    @objc private func submit() { context.emit("onSubmit", field.stringValue) }
    func dismantle() { field.action = nil; field.target = nil; field.delegate = nil }
}

@MainActor final class EditorControl: NSObject, NativeComponent, NSTextViewDelegate {
    struct Options: Decodable {
        let text: String
        let editable, mono: Bool?
        let size, padding: CGFloat?
        let background, reset: Int?
    }
    private let scroll = NSScrollView()
    private let editor = NSTextView()
    var view: NSView { scroll }
    let context: NativeContext
    private var reset: Int?
    private var last: String?
    init(context: NativeContext) {
        self.context = context
        super.init()
        editor.isRichText = false
        editor.isHorizontallyResizable = false
        editor.isVerticallyResizable = true
        editor.autoresizingMask = [.width]
        editor.textContainer?.widthTracksTextView = true
        editor.isAutomaticQuoteSubstitutionEnabled = false
        editor.isAutomaticDashSubstitutionEnabled = false
        editor.delegate = self
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.documentView = editor
    }
    func update(_ options: Options) {
        let inset = max(0, options.padding ?? 8)
        editor.textContainerInset = NSSize(width: inset, height: inset)
        editor.isEditable = options.editable == true
        editor.isSelectable = true
        editor.allowsUndo = editor.isEditable
        editor.font = options.mono == true ? .monospacedSystemFont(ofSize: size(options.size), weight: .regular)
            : .systemFont(ofSize: size(options.size))
        editor.textColor = .labelColor
        let fill = options.background.map(NSColor.init(fvRGB:)) ?? .textBackgroundColor
        editor.backgroundColor = fill
        scroll.backgroundColor = fill
        if last != options.text && editor.string != options.text {
            editor.string = options.text
        }
        last = options.text
        if reset != options.reset {
            reset = options.reset
            editor.scrollRangeToVisible(NSRange(location: 0, length: 0))
        }
    }
    func textDidChange(_ notification: Notification) { context.emit("onChange", editor.string) }
    func dismantle() { editor.delegate = nil }
}
