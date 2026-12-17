import ForeignViewsModules
import AppKit

private func size(_ proposed: CGFloat?, _ fallback: CGFloat = 13) -> CGFloat {
    min(512, max(1, proposed ?? fallback))
}

#if !FV_OMIT_APPKIT_LABEL
@MainActor final class LabelControl: NativeComponent {
    struct Options: Decodable {
        let text: String
        let size: CGFloat?
        let weight: String?
        let secondary, mono, truncate, selectable: Bool?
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
        if label.isSelectable != (options.selectable == true) { label.isSelectable = options.selectable == true }
        if label.stringValue != options.text { label.stringValue = options.text }
        label.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    }
}
#endif

#if !FV_OMIT_APPKIT_SYMBOL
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
#endif

#if !FV_OMIT_APPKIT_BUTTON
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
#endif

#if !FV_OMIT_APPKIT_SEGMENTS
@MainActor final class SegmentsControl: NSObject, NativeComponent {
    struct Options: Decodable {
        let labels: [String]
        let selected, revision: Int
    }
    private let control = NSSegmentedControl()
    private let context: NativeContext
    private var revision = 0
    var view: NSView { control }

    static func prepare(_ options: Options, data: Data?, previous: Options?) throws -> Options {
        guard data == nil, options.labels.count <= 64, options.labels.indices.contains(options.selected),
              (1...9_007_199_254_740_991).contains(options.revision)
        else { throw WireError.invalid("invalid segments") }
        if let previous {
            guard options.revision > previous.revision ||
                    (options.revision == previous.revision && options.labels == previous.labels)
            else { throw WireError.invalid("stale segment labels") }
        }
        return options
    }

    init(context: NativeContext) {
        self.context = context
        super.init()
        control.trackingMode = .selectOne
        control.target = self
        control.action = #selector(changed)
    }
    func update(_ state: Options) {
        if revision != state.revision {
            revision = state.revision
            if control.segmentCount != state.labels.count { control.segmentCount = state.labels.count }
            for (index, label) in state.labels.enumerated() {
                if control.label(forSegment: index) != label { control.setLabel(label, forSegment: index) }
            }
        }
        control.selectedSegment = state.selected
    }
    @objc private func changed() {
        let index = control.selectedSegment
        guard (0..<control.segmentCount).contains(index) else { return }
        context.emit("onChange", index, revision: revision)
    }
    func dismantle() { control.target = nil; control.action = nil }
}
#endif

#if !FV_OMIT_APPKIT_OPEN
/// The button owns the current sheet until AppKit completes or cancels it.
@MainActor protocol OpenFileSheet: AnyObject {
    var url: URL? { get }
    func beginSheetModal(for window: NSWindow, completionHandler: @escaping (NSApplication.ModalResponse) -> Void)
    func cancel(_ sender: Any?)
}
extension NSOpenPanel: OpenFileSheet {}

@MainActor final class OpenControl: NSObject, NativeComponent, NativeCommandComponent {
    enum Command: Decodable, Sendable {
        case choose
        init(from decoder: Decoder) throws {
            let request = try NativeCall(decoder)
            guard request.name == "choose" else { throw NativeModuleError.invalidCommand }
            try request.noValue()
            self = .choose
        }
    }
    func perform(_ command: Command) { if button.isEnabled { choose() } }

    struct Options: Decodable { let title: String; let symbol, shortcut: String? }
    private let button = NSButton()
    private let context: NativeContext
    let makeSheet: () -> any OpenFileSheet
    private var sheet: (any OpenFileSheet)?
    var view: NSView { button }
    convenience init(context: NativeContext) {
        self.init(context: context) {
            let panel = NSOpenPanel()
            panel.allowsMultipleSelection = false
            panel.canChooseDirectories = false
            panel.canChooseFiles = true
            return panel
        }
    }
    init(context: NativeContext, makeSheet: @escaping () -> any OpenFileSheet) {
        self.context = context
        self.makeSheet = makeSheet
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
        let panel = makeSheet()
        sheet = panel
        panel.beginSheetModal(for: window) { [weak self, weak panel] result in
            guard let self, let panel, self.sheet === panel else { return }
            self.sheet = nil
            if result == .OK, let url = panel.url, url.isFileURL {
                self.context.emit("onOpen", url.path)
            }
        }
    }
    func dismantle() {
        let active = sheet
        sheet = nil
        active?.cancel(nil)
        button.action = nil
        button.target = nil
    }
}
#endif

#if !FV_OMIT_APPKIT_SEARCH || !FV_OMIT_APPKIT_EDITOR
// Native input can advance between ui_step and the worker's next ui_apply.
// Only accept a write based on the latest delivered edit. While an input
// method owns marked text it also owns the selection and typing attributes.
@MainActor final class TextSession {
    private let context: NativeContext
    private var revision = 0
    private var last: String?
    private var reset: Int?
    private var applying = false
    private var composing = false

    init(_ context: NativeContext) { self.context = context }

    func changed(_ text: String, in editor: NSTextView?) {
        guard !applying else { return }
        composing = editor?.hasMarkedText() == true
        if composing { return }
        revision += 1
        context.emit("onChange", text, revision: revision)
    }

    func finish(_ text: String) {
        if composing { changed(text, in: nil) }
    }

    func accepts(_ sequence: Int?, in editor: NSTextView?) -> Bool {
        (sequence ?? 0) == revision && !composing && editor?.hasMarkedText() != true
    }

    func update(_ value: String?, sequence: Int?, reset token: Int?, current: String,
                editor: NSTextView?, write: (String) -> Void) {
        guard accepts(sequence, in: editor) else { return }
        let force = token != reset && token != nil
        defer { last = value; reset = token }
        guard let value, (force || last != value), value != current else { return }
        let selection = editor?.selectedRange()
        applying = true
        defer { applying = false }
        write(value)
        if let editor, let selection, selection.location != NSNotFound {
            let string = value as NSString
            // Preserve the UTF-16 range without splitting a composed character.
            func boundary(_ offset: Int) -> Int {
                if offset >= string.length { return string.length }
                return string.rangeOfComposedCharacterSequence(at: offset).location
            }
            let start = force ? 0 : boundary(selection.location)
            let end = force ? 0 : boundary(NSMaxRange(selection))
            editor.setSelectedRange(NSRange(location: start, length: end - start))
        }
    }
}
#endif

#if !FV_OMIT_APPKIT_SEARCH
@MainActor final class SearchControl: NSObject, NativeComponent, NSSearchFieldDelegate {
    struct Options: Decodable { let placeholder, value: String?; let focusToken, editSequence, reset: Int? }
    let field = NSSearchField()
    var view: NSView { field }
    private let context: NativeContext
    private var token: Int?
    private let session: TextSession
    init(context: NativeContext) {
        self.context = context
        session = TextSession(context)
        super.init()
        field.delegate = self
        field.target = self
        field.action = #selector(submit)
        field.sendsSearchStringImmediately = false
        field.sendsWholeSearchString = true
    }
    func update(_ options: Options) {
        if field.placeholderString != options.placeholder { field.placeholderString = options.placeholder }
        session.update(options.value, sequence: options.editSequence, reset: options.reset,
                       current: field.stringValue, editor: field.currentEditor() as? NSTextView) { field.stringValue = $0 }
        if let t = options.focusToken, token != t {
            token = t
            DispatchQueue.main.async { [weak self] in
                guard let self, self.context.isMounted else { return }
                self.field.window?.makeFirstResponder(self.field)
            }
        }
    }
    func controlTextDidChange(_ notification: Notification) {
        session.changed(field.stringValue, in: field.currentEditor() as? NSTextView)
    }
    func controlTextDidEndEditing(_ notification: Notification) { session.finish(field.stringValue) }
    @objc private func submit() { context.emit("onSubmit", field.stringValue) }
    func dismantle() { field.action = nil; field.target = nil; field.delegate = nil }
}
#endif

#if !FV_OMIT_APPKIT_EDITOR
@MainActor final class EditorControl: NSObject, NativeComponent, NSTextViewDelegate {
    struct Options: Decodable {
        let text: String
        let editable, mono: Bool?
        let size, padding: CGFloat?
        let background, reset, editSequence: Int?
    }
    private let scroll = NSScrollView()
    private let editor = NSTextView()
    var view: NSView { scroll }
    let context: NativeContext
    private var reset: Int?
    private let session: TextSession
    init(context: NativeContext) {
        self.context = context
        session = TextSession(context)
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
        guard session.accepts(options.editSequence, in: editor) else { return }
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
        session.update(options.text, sequence: options.editSequence, reset: options.reset,
                       current: editor.string, editor: editor) { editor.string = $0 }
        if reset != options.reset {
            reset = options.reset
            editor.scrollRangeToVisible(NSRange(location: 0, length: 0))
        }
    }
    func textDidChange(_ notification: Notification) { session.changed(editor.string, in: editor) }
    func textDidEndEditing(_ notification: Notification) { session.finish(editor.string) }
    func dismantle() { editor.delegate = nil }
}
#endif
