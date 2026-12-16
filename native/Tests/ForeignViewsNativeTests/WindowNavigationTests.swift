#if !FV_OMIT_NAVIGATION
import AppKit
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor struct WindowNavigationTests {
    private func flag(_ id: FieldID, _ value: Bool) -> [UInt8] { [id.rawValue, value ? 1 : 0] }
    private func width(_ value: Double) -> [UInt8] { [FieldID.width.rawValue] + number(value) }

    private func layout() -> [UInt8] {
        packet(
            create(1, .button, [field(.label, "New"), field(.icon, "plus"), field(.shortcut, "cmd+n")]),
            create(2, .button, [field(.label, "Open"), field(.icon, "folder")]),
            create(3, .menu, [field(.label, "Options")], [2]),
            create(4, .toolbarGroup, [], [1, 3]),
            create(5, .divider), create(6, .field, [field(.label, "Search"), text("")]),
            create(7, .toolbar, [field(.title, "Library"), field(.subtitle, "2 items")], [5, 4, 6]),
            create(8, .button, [field(.label, "Reveal")]), create(9, .menu, [field(.label, "Actions")], [8]),
            create(10, .sidebarItem, [field(.label, "Nested")]),
            create(11, .sidebarItem, [field(.label, "First"), flag(.expanded, false)], [9, 10]),
            create(12, .sidebarItem, [field(.label, "Second"), flag(.selected, true)]),
            create(13, .sidebarSection, [field(.label, "Places")], [11, 12]),
            create(14, .text, [text("Status")]), create(15, .sidebarFooter, [], [14]),
            create(16, .sidebar, [width(212), flag(.collapsed, false)], [13, 15]),
            create(17, .text, [text("List")]), create(18, .splitPane, [width(335)], [17]),
            create(19, .text, [text("Detail")]), create(20, .splitPane, [], [19]),
            create(21, .splitView, [], [7, 16, 18, 20]), splice(0, 0, 0, [21]))
    }

    private func findOutline(_ view: NSView) -> NSOutlineView? {
        if let outline = view as? NSOutlineView { return outline }
        for child in view.subviews { if let outline = findOutline(child) { return outline } }
        return nil
    }

    @Test func nativeControlsKeepIdentityAndTargetAfterEdits() async throws {
        _ = NSApplication.shared
        let rect = NSRect(x: 0, y: 0, width: 1200, height: 720)
        let window = WindowPresentation.hiddenWindow(rect: rect, style: [.titled, .resizable, .fullSizeContentView])
        window.isReleasedWhenClosed = false
        window.title = "Original"
        window.appearance = NSAppearance(named: .aqua)
        let content = WindowContent(frame: rect)
        window.contentViewController = content.makeController()
        window.contentMinSize = NSSize(width: 880, height: 420)
        window.setContentSize(rect.size)
        var events: [(UInt32, UInt32)] = []
        let tree = Tree { id, event, _, _, _, _ in events.append((id, event)) }
        tree.content = content
        defer { tree.dispose(); window.close() }
        try apply(layout(), to: tree)
        window.contentView?.layoutSubtreeIfNeeded()
        await Task.yield()
        window.contentView?.layoutSubtreeIfNeeded()
        window.layoutIfNeeded()
        window.contentView?.superview?.layoutSubtreeIfNeeded()
        let nav = try #require(tree.elements[21]?.projection?.navigation)
        let split = nav.split.splitView
        #expect(window.title == "Library" && window.subtitle == "2 items")
        #expect(split.arrangedSubviews.count == 3)
        #expect(abs(split.arrangedSubviews[0].frame.width - 212) < 2)
        #expect(abs(split.arrangedSubviews[1].frame.width - 335) < 2)
        let toolbar = try #require(window.toolbar)
        #expect(toolbar.items.first is NSTrackingSeparatorToolbarItem)
        let group = try #require(toolbar.items.compactMap { $0 as? NSToolbarItemGroup }.first)
        let button = try #require(group.subitems.first)
        #expect(button.label == "New" && button.isEnabled)
        #expect((group.subitems.last as? NSMenuToolbarItem)?.menu.items.first?.title == "Open")
        #expect(NSApp.sendAction(try #require(button.action), to: button.target, from: button))
        #expect(events.last?.0 == 1)
        let search = try #require(toolbar.items.compactMap { $0 as? NSSearchToolbarItem }.first)
        let fieldView = search.searchField
        let shortcut = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
             timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "f",
             charactersIgnoringModifiers: "f", isARepeat: false, keyCode: 3))
        #expect(content.performKeyEquivalent(with: shortcut))
        #expect(fieldView.currentEditor() != nil)
        fieldView.stringValue = "abc"
        nav.bar.controlTextDidChange(Notification(name: NSControl.textDidChangeNotification, object: fieldView))
        #expect(events.last?.0 == 6 && events.last?.1 == EventID.text.rawValue)
        split.setPosition(250, ofDividerAt: 0)
        let resized = split.arrangedSubviews[0].frame.width
        try apply(packet(patch(6, [text("new")]), patch(7, [field(.subtitle, "3 items")]),
                         patch(4, [flag(.disabled, true)])), to: tree)
        #expect(window.toolbar === toolbar && search.searchField === fieldView)
        #expect(fieldView.stringValue == "new" && window.subtitle == "3 items")
        #expect(fieldView.currentEditor() != nil)
        #expect(!button.isEnabled)
        #expect(abs(resized - split.arrangedSubviews[0].frame.width) < 1)
        let source = try #require(nav.split.splitViewItems.first?.viewController as? WindowSidebar)
        let outline = try #require(findOutline(source.view))
        #expect(outline.style == .sourceList && outline.numberOfRows == 3)
        #expect(outline.selectedRow == 2)
        #if DEBUG
        // The window server does not composite the sidebar glass for hidden
        // windows. Ensure both its rows and the separate titlebar get drawn.
        let before = source.view.subviews.count
        let outlineStyle = outline.selectionHighlightStyle
        let selected = outline.selectedRow
        let row = try #require(outline.rowView(atRow: selected, makeIfNecessary: true))
        let style = row.selectionHighlightStyle
        let cell = outline.view(atColumn: 0, row: selected, makeIfNecessary: true) as? NSTableCellView
        let label = try #require(cell?.textField)
        let frame = label.convert(label.bounds, to: nil)
        let bitmap = try await offscreenBitmap(window)
        let scale = CGFloat(bitmap.pixelsWide) / window.frame.width
        func ink(in rect: NSRect) -> Bool {
            var colors: Set<NSColor> = []
            for y in Int(rect.minY * scale)..<Int(rect.maxY * scale) {
                for x in Int(rect.minX * scale)..<Int(rect.maxX * scale) {
                    if let pixel = bitmap.colorAt(x: x, y: y) { colors.insert(pixel) }
                    if colors.count > 16 { return true }
                }
            }
            return false
        }
        #expect(ink(in: NSRect(x: 12, y: 8, width: 90, height: 36)))
        #expect(ink(in: NSRect(x: 10, y: 60, width: 140, height: 90)))
        // The selection itself can be a black mask in a light appearance.
        // Check the glyphs inside the label, away from the icon and badge.
        #expect(ink(in: NSRect(x: frame.minX, y: window.frame.height - frame.maxY,
                              width: frame.width, height: frame.height)))
        #expect(outline.selectionHighlightStyle == outlineStyle)
        #expect(row.selectionHighlightStyle == style && outline.selectedRow == selected)
        #expect(fieldView.currentEditor() != nil)
        #expect(source.view.subviews.count == before)
        #endif
        let first = try #require(outline.item(atRow: 1))
        outline.expandItem(first)
        #expect(outline.numberOfRows == 4)
        #expect(events.last?.0 == 11 && events.last?.1 == EventID.toggle.rawValue)
        let menu = try #require(source.makeMenu(for: 1))
        try apply(packet(patch(11, [field(.badge, "12")]), splice(13, 0, 2, [12, 11])), to: tree)
        #expect(outline.selectedRow == 1)
        #expect(outline.isItemExpanded(first))
        menu.performActionForItem(at: 0)
        #expect(events.last?.0 == 8)
        outline.selectRowIndexes(IndexSet(integer: 2), byExtendingSelection: false)
        #expect(events.last?.0 == 11 && events.last?.1 == EventID.press.rawValue)
        try apply(packet(splice(13, 1, 1, [])), to: tree)
        let count = events.count
        menu.performActionForItem(at: 0)
        #expect(events.count == count)
        try apply(packet(patch(16, [flag(.collapsed, true)])), to: tree)
        #expect(nav.split.splitViewItems[0].isCollapsed)
        #expect(events.count == count)
        nav.split.splitViewItems[0].isCollapsed = false
        #expect(events.last?.0 == 16 && events.last?.1 == EventID.toggle.rawValue)
        try apply(packet(splice(0, 0, 1, [])), to: tree)
        #expect(window.toolbar == nil && window.title == "Original")
        #expect(!window.isVisible && !window.isKeyWindow)
    }

    @Test func swiftUIHostCanMountAndRemoveWindowControls() async throws {
        _ = NSApplication.shared
        let rect = NSRect(x: 0, y: 0, width: 1100, height: 610)
        let window = WindowPresentation.hiddenWindow(rect: rect, style: [.titled, .resizable, .fullSizeContentView])
        window.isReleasedWhenClosed = false
        let tree = Tree { _,_,_,_,_,_ in }
        defer { tree.dispose(); window.close() }
        let host = NSHostingView(rootView: SceneHost(root: tree.root, notice: Notice()))
        host.safeAreaRegions = []
        window.contentView = host
        window.setContentSize(rect.size)
        try apply(layout(), to: tree)
        for _ in 0..<8 where window.toolbar == nil {
            window.layoutIfNeeded()
            host.layoutSubtreeIfNeeded()
            await Task.yield()
        }
        #expect(window.toolbar != nil && window.title == "Library")
        #expect(tree.elements[21]?.projection?.navigation?.split.splitViewItems.count == 3)
        try apply(packet(splice(21, 0, 1, [])), to: tree)
        #expect(window.toolbar == nil)
        #expect(!window.isVisible)
    }

    @Test func invalidLayoutIsRejectedAtomically() throws {
        let tree = Tree { _,_,_,_,_,_ in }
        defer { tree.dispose() }
        try apply(layout(), to: tree)
        for invalid in [
            packet(create(22, .sidebar), splice(21, 0, 0, [22])),
            packet(patch(7, [field(.title, "Invalid")]), create(22, .field), splice(7, 0, 0, [22])),
            packet(create(22, .text), splice(0, 0, 0, [22])),
            packet(create(22, .text), splice(9, 0, 1, [22])),
            packet(create(22, .divider), create(23, .divider), splice(7, 0, 0, [22, 23])),
            packet(splice(18, 0, 1, [])), packet(patch(16, [width(-2)]))
        ] {
            #expect(throws: WireError.self) { try apply(invalid, to: tree) }
            #expect(tree.elements[22] == nil && tree.elements[7]?.props.title == "Library")
        }
        let embedded = Tree(allowsMenus: false) { _,_,_,_,_,_ in }
        #expect(throws: WireError.self) { try apply(layout(), to: embedded) }
        #expect(embedded.root.children.isEmpty)
    }
}
#endif
