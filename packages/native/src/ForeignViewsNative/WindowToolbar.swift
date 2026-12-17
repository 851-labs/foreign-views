#if !FV_OMIT_NAVIGATION
import AppKit
import SwiftUI

/// A tracking menu keeps its original command handles. A removed, hidden or
/// disabled row cannot act on a new occupant of the same outline index.
@MainActor enum WindowCommands {
    static func enabled(_ path: [Element]) -> Bool {
        path.allSatisfy { $0.live && $0.props.hidden != true && $0.props.disabled != true }
    }

    static func image(_ node: Element) -> NSImage? {
        node.props.icon.flatMap {
            NSImage(systemSymbolName: $0, accessibilityDescription: node.props.accessible ?? node.props.label)
        }
    }

    static func menu(_ node: Element, parents: [Element] = [],
                     create: (String) -> NSMenu = NSMenu.init(title:)) -> NSMenu {
        let result = create(node.props.label ?? "")
        result.autoenablesItems = false
        let path = parents + [node]
        for child in node.children where child.props.hidden != true {
            if child.kind == .divider {
                if result.items.last?.isSeparatorItem == false { result.addItem(.separator()) }
            } else {
                let item = Command(title: child.props.label ?? "", action: nil, keyEquivalent: "")
                item.path = path + [child]
                item.isEnabled = enabled(item.path)
                item.image = image(child)
                item.state = child.props.selected == true ? .on : .off
                if child.kind == .menu {
                    item.submenu = menu(child, parents: path, create: create)
                } else {
                    item.target = item
                    item.action = #selector(Command.run)
                    if let key = child.props.keyboardShortcut {
                        item.keyEquivalent = String(key.key.character)
                        item.keyEquivalentModifierMask = modifiers(key.modifiers)
                    }
                }
                result.addItem(item)
            }
        }
        if result.items.last?.isSeparatorItem == true { result.removeItem(at: result.numberOfItems - 1) }
        return result
    }

    private final class Command: NSMenuItem {
        var path: [Element] = []
        @MainActor @objc func run() {
            if WindowCommands.enabled(path) { path.last?.emit(.press) }
        }
    }

    private static func modifiers(_ flags: EventModifiers) -> NSEvent.ModifierFlags {
        var result: NSEvent.ModifierFlags = []
        if flags.contains(.command) { result.insert(.command) }
        if flags.contains(.shift) { result.insert(.shift) }
        if flags.contains(.option) { result.insert(.option) }
        if flags.contains(.control) { result.insert(.control) }
        return result
    }

    static func matches(_ shortcut: KeyboardShortcut, _ event: NSEvent) -> Bool {
        modifiers(shortcut.modifiers) == event.modifierFlags.intersection([.command, .shift, .option, .control])
            && String(shortcut.key.character).lowercased() == event.charactersIgnoringModifiers?.lowercased()
    }
}

@MainActor final class WindowToolbar: NSObject, NSToolbarDelegate, NSSearchFieldDelegate {
    private typealias ID = NSToolbarItem.Identifier
    private let split: NSSplitView
    let toolbar = NSToolbar(identifier: "ForeignViews-" + UUID().uuidString)
    private weak var window: NSWindow?
    private var restore: (() -> Void)?
    private var declaration: Element?
    private var identifiers: [ID] = []
    private var items: [ID: NSToolbarItem] = [:]
    private var actions: [ID: [Element]] = [:]
    private var shortcuts: [[Element]] = []
    private let field = NSSearchField()
    private var search: Element?
    private var focusToken: Int?
    private var requestFocus = false

    init(split: NSSplitView) {
        self.split = split
        super.init()
        toolbar.displayMode = .iconOnly
        toolbar.delegate = self
        field.sendsSearchStringImmediately = true
        field.delegate = self
    }

    func attach(to window: NSWindow) {
        if self.window === window, window.toolbar === toolbar { return }
        detach()
        self.window = window
        let original = window.toolbar
        let style = window.toolbarStyle
        let visibility = window.titleVisibility
        let separator = window.titlebarSeparatorStyle
        let title = window.title, subtitle = window.subtitle
        restore = { [weak window] in
            window?.toolbar = original
            window?.title = title
            window?.subtitle = subtitle
            window?.toolbarStyle = style
            window?.titleVisibility = visibility
            window?.titlebarSeparatorStyle = separator
        }
        window.toolbarStyle = .unified
        window.titlebarSeparatorStyle = .none
        updateTitle()
        window.toolbar = toolbar
        if requestFocus { focus() }
    }

    private func updateTitle() {
        guard let window, let props = declaration?.props else { return }
        window.titleVisibility = props.title == nil ? .hidden : .visible
        if let title = props.title, window.title != title { window.title = title }
        if window.subtitle != props.subtitle ?? "" { window.subtitle = props.subtitle ?? "" }
    }

    func detach() {
        if window?.toolbar === toolbar { restore?() }
        restore = nil
        window = nil
    }

    func clearItems() {
        toolbar.itemIdentifiers = []
        identifiers = []
        items = [:]
        actions = [:]
        shortcuts = []
        declaration = nil
        search = nil
        focusToken = nil
        requestFocus = false
    }

    private func id(_ node: Element) -> ID { ID("fv.item.\(node.id)") }

    func update(_ node: Element) {
        declaration = node
        updateTitle()
        var next: [ID] = []
        var retained: Set<ID> = []
        var boundary = 0
        var previousButton = false
        actions.removeAll(keepingCapacity: true)
        shortcuts.removeAll(keepingCapacity: true)
        var nextSearch: Element?

        func configure(_ child: Element, parents: [Element]) -> NSToolbarItem {
            let key = id(child)
            retained.insert(key)
            let path = parents + [child]
            let p = child.props
            let item: NSToolbarItem
            if child.kind == .menu {
                let button = items[key] as? NSMenuToolbarItem ?? NSMenuToolbarItem(itemIdentifier: key)
                button.menu = WindowCommands.menu(child, parents: parents)
                // A grouped menu is already a distinct toolbar segment.
                button.showsIndicator = parents.count == 1
                collectShortcuts(child, path: path)
                item = button
            } else {
                actions[key] = path
                if p.shortcut != nil { shortcuts.append(path) }
                item = items[key] ?? NSToolbarItem(itemIdentifier: key)
                item.target = self
                item.action = #selector(invoke(_:))
            }
            item.autovalidates = false
            item.label = p.label ?? ""
            item.toolTip = p.help ?? p.label
            item.image = WindowCommands.image(child)
            item.title = item.image == nil ? item.label : ""
            item.isBordered = true
            item.isEnabled = WindowCommands.enabled(path)
            item.style = p.prominent == true ? .prominent : .plain
            items[key] = item
            return item
        }

        for child in node.children where child.props.hidden != true {
            var key = id(child)
            let item: NSToolbarItem
            var isButton = false
            switch child.kind {
            case .spacer:
                next.append(child.props.width == nil ? .flexibleSpace : .space)
                previousButton = false
                continue
            case .divider:
                key = ID(key.rawValue + ".\(boundary)")
                item = items[key] ?? NSTrackingSeparatorToolbarItem(identifier: key, splitView: split, dividerIndex: boundary)
                item.visibilityPriority = .high
                boundary += 1
            case .field:
                nextSearch = child
                let input = items[key] as? NSSearchToolbarItem ?? NSSearchToolbarItem(itemIdentifier: key)
                if input.searchField !== field { input.searchField = field }
                input.label = child.props.label ?? "Search"
                input.preferredWidthForSearchField = max(30, child.props.width ?? 180)
                input.visibilityPriority = .high
                field.placeholderString = input.label
                field.setAccessibilityLabel(child.props.accessible ?? input.label)
                field.isEnabled = WindowCommands.enabled([node, child])
                let value = child.props.text ?? ""
                if field.stringValue != value { field.stringValue = value }
                let token = child.props.focusToken
                if (token ?? 0) != 0 && (child !== search || token != focusToken) { requestFocus = true }
                focusToken = token
                item = input
            case .toolbarGroup:
                let members = child.children.filter { $0.props.hidden != true }
                if members.isEmpty { continue }
                let group = items[key] as? NSToolbarItemGroup ?? NSToolbarItemGroup(itemIdentifier: key)
                let controls = members.map { configure($0, parents: [node, child]) }
                if group.subitems.map(\.itemIdentifier) != controls.map(\.itemIdentifier) {
                    group.subitems = controls
                    group.selectionMode = .momentary
                    group.controlRepresentation = .expanded
                }
                group.autovalidates = false
                group.isBordered = true
                group.label = child.props.accessible ?? controls.map(\.label).joined(separator: ", ")
                group.isEnabled = controls.contains { $0.isEnabled }
                isButton = true
                item = group
            default:
                item = configure(child, parents: [node])
                item.visibilityPriority = .high
                isButton = true
            }
            if previousButton && isButton { next.append(.space) }
            previousButton = isButton
            next.append(key)
            retained.insert(key)
            items[key] = item
        }
        search = nextSearch
        if search == nil { focusToken = nil; requestFocus = false }
        items = items.filter { retained.contains($0.key) }
        // Never remove and reinsert the search field for a keystroke.
        if identifiers != next {
            identifiers = next
            toolbar.itemIdentifiers = next
        }
        if requestFocus && window != nil { focus() }
    }

    private func collectShortcuts(_ parent: Element, path: [Element]) {
        for child in parent.children {
            if child.kind == .menu { collectShortcuts(child, path: path + [child]) }
            if child.kind == .button && child.props.shortcut != nil { shortcuts.append(path + [child]) }
        }
    }

    @objc private func invoke(_ item: NSToolbarItem) {
        guard let path = actions[item.itemIdentifier], WindowCommands.enabled(path) else { return }
        path.last?.emit(.press)
    }

    private func focus() {
        requestFocus = false
        guard let search, field.isEnabled, let item = items[id(search)] as? NSSearchToolbarItem else { return }
        item.beginSearchInteraction()
        if let window, field.window === window, window.makeFirstResponder(field) {
            field.currentEditor()?.selectAll(nil)
        }
    }

    func handle(_ event: NSEvent) -> Bool {
        guard let window, window.toolbar === toolbar else { return false }
        if let search, field.isEnabled, search.live, WindowCommands.matches(.init("f", modifiers: .command), event) {
            focus()
            return true
        }
        // Plain editing keys always belong to an active field editor.
        if window.firstResponder is NSTextView && event.modifierFlags.intersection([.control, .command]).isEmpty {
            return false
        }
        for path in shortcuts where WindowCommands.enabled(path) {
            if let key = path.last?.props.keyboardShortcut, WindowCommands.matches(key, event) {
                path.last?.emit(.press)
                return true
            }
        }
        return false
    }

    func controlTextDidChange(_ notification: Notification) {
        guard let search, field.isEnabled, search.props.text != field.stringValue else { return }
        search.props.text = field.stringValue
        search.emit(.text, text: field.stringValue)
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        guard selector == #selector(NSResponder.insertNewline(_:)), let search, field.isEnabled else { return false }
        search.emit(.submit)
        return true
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] { identifiers }
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] { identifiers }
    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier identifier: NSToolbarItem.Identifier,
                 willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? { items[identifier] }
}
#endif
