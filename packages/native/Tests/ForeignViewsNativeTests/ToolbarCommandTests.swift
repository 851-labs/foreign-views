#if !FV_OMIT_NAVIGATION
import AppKit
import Testing
@testable import ForeignViewsNative

@MainActor struct ToolbarCommandTests {
    @Test func detachedHostDoesNotKeepAControllerOrConsumeShortcuts() throws {
        _ = NSApplication.shared
        weak var retained: WindowNavigation?
        let host = autoreleasepool {
            let nav = WindowNavigation()
            retained = nav
            let view = nav.view
            nav.dismantle()
            return view
        }
        #expect(retained == nil)
        let event = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
            timestamp: 0, windowNumber: 0, context: nil, characters: "f", charactersIgnoringModifiers: "f",
            isARepeat: false, keyCode: 3))
        #expect(!host.performKeyEquivalent(with: event))
    }

    @Test func removingAndReorderingPanesRetainsSurvivingControllers() throws {
        _ = NSApplication.shared
        let nav = WindowNavigation()
        _ = nav.view
        defer { nav.dismantle() }
        let sink: ElementSink = { _, _, _, _, _, _ in }
        let first = Element(id: 1, kind: .splitPane, children: [
            Element(id: 2, kind: .text, props: Props(text: "Library"), sink: sink),
        ], sink: sink)
        let second = Element(id: 3, kind: .splitPane, children: [
            Element(id: 4, kind: .text, props: Props(text: "Detail"), sink: sink),
        ], sink: sink)
        let root = Element(id: 5, kind: .splitView, children: [first, second], sink: sink)
        nav.update(root)
        let initial = nav.split.splitViewItems
        try #require(initial.count == 2)
        root.children = [second, first]
        nav.refresh(root, patched: [], edited: [root.id])
        #expect(nav.split.splitViewItems[0] === initial[1])
        #expect(nav.split.splitViewItems[1] === initial[0])
        root.children = [first]
        nav.refresh(root, patched: [], edited: [root.id])
        #expect(nav.split.splitViewItems == [initial[0]])
        #expect(initial[1].viewController.parent == nil)
    }

    @Test func toolbarSearchAndMenuShortcutsRespectTheResponderChain() throws {
        _ = NSApplication.shared
        let frame = NSRect(x: 0, y: 0, width: 1120, height: 640)
        let window = WindowPresentation.hiddenWindow(rect: frame, style: [.titled, .resizable, .fullSizeContentView])
        window.isReleasedWhenClosed = false
        window.title = "Original"
        window.subtitle = "Original subtitle"
        let nav = WindowNavigation()
        window.contentViewController = nav
        defer { nav.dismantle(); window.close() }
        var events: [(UInt32, UInt32)] = []
        func node(_ id: UInt32, _ kind: Kind, _ props: Props = Props(), _ children: [Element] = []) -> Element {
            Element(id: id, kind: kind, props: props, children: children) { id, event, _, _, _, _ in
                events.append((id, event))
            }
        }
        let command = node(1, .button, Props(icon: "tray", selected: true, shortcut: "cmd+ctrl+alt+shift+k"))
        let nested = node(2, .menu, Props(label: "Move"), [command])
        let actions = node(3, .menu, Props(), [
            node(4, .divider), node(5, .button, Props(label: "New")), node(6, .divider),
            node(7, .divider), nested, node(8, .divider),
        ])
        let field = node(9, .field)
        let button = node(10, .button, Props(icon: "plus", shortcut: "cmd+n"))
        let toolbar = node(11, .toolbar, Props(title: "Files"), [
            button, actions, node(12, .spacer, Props(width: 18)), node(13, .spacer), field,
        ])
        let pane = node(14, .splitPane, Props(), [node(15, .text, Props(text: "Files"))])
        let root = node(16, .splitView, Props(), [toolbar, pane])
        nav.update(root)
        window.layoutIfNeeded()
        window.contentView?.superview?.layoutSubtreeIfNeeded()
        let bar = nav.bar
        let ids = bar.toolbarAllowedItemIdentifiers(bar.toolbar)
        #expect(ids == bar.toolbarDefaultItemIdentifiers(bar.toolbar))
        #expect(ids.filter { $0 == .space }.count == 2 && ids.contains(.flexibleSpace))
        #expect(window.subtitle.isEmpty && window.title == "Files")
        let menuButton = try #require(bar.toolbar.items.compactMap { $0 as? NSMenuToolbarItem }.first)
        #expect(menuButton.showsIndicator && menuButton.label.isEmpty)
        let menu = menuButton.menu
        try #require(menu.items.count == 3)
        #expect(menu.items[1].isSeparatorItem && menu.items[0].title == "New")
        let move = try #require(menu.items[2].submenu)
        let item = try #require(move.items.first)
        let modifiers: NSEvent.ModifierFlags = [.command, .control, .option, .shift]
        #expect(item.keyEquivalent == "k" && item.keyEquivalentModifierMask == modifiers)
        #expect(item.state == .on && item.image != nil)

        func key(_ letter: String, _ flags: NSEvent.ModifierFlags) throws -> NSEvent {
            try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: flags,
                timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: letter,
                charactersIgnoringModifiers: letter, isARepeat: false, keyCode: 40))
        }
        let shortcut = try key("K", modifiers)
        #expect(nav.view.performKeyEquivalent(with: shortcut))
        #expect(events.last?.0 == command.id && events.last?.1 == EventID.press.rawValue)
        nested.props.disabled = true
        #expect(!bar.handle(shortcut))
        move.performActionForItem(at: 0)
        #expect(events.count == 1)
        let new = try key("n", .command)
        #expect(nav.view.performKeyEquivalent(with: new))
        #expect(events.last?.0 == button.id)

        let input = try #require(bar.toolbar.items.compactMap { $0 as? NSSearchToolbarItem }.first)
        #expect(input.label == "Search" && input.searchField.stringValue.isEmpty)
        field.props.focusToken = 1
        field.props.text = "Files"
        nav.refresh(root, patched: [field.id], edited: [])
        let editor = try #require(input.searchField.currentEditor() as? NSTextView)
        #expect(editor.selectedRange() == NSRange(location: 0, length: 5))
        let plain = try key("x", [])
        #expect(!bar.handle(plain))
        #expect(!bar.control(input.searchField, textView: editor, doCommandBy: #selector(NSResponder.insertTab(_:))))
        #expect(bar.control(input.searchField, textView: editor, doCommandBy: #selector(NSResponder.insertNewline(_:))))
        #expect(events.last?.0 == field.id && events.last?.1 == EventID.submit.rawValue)
        field.props.disabled = true
        nav.refresh(root, patched: [field.id], edited: [])
        #expect(!bar.control(input.searchField, textView: editor, doCommandBy: #selector(NSResponder.insertNewline(_:))))
        bar.detach()
        #expect(!bar.handle(new))
        #expect(window.title == "Original" && window.subtitle == "Original subtitle")
    }
}
#endif
