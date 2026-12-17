#if !FV_OMIT_NAVIGATION
import AppKit
import Testing
@testable import ForeignViewsNative

@MainActor struct SidebarInteractionTests {
    private final class TrackingMenu: NSMenu {
        var anchor: NSPoint?
        weak var source: NSView?
        override func popUp(positioning item: NSMenuItem?, at location: NSPoint, in view: NSView?) -> Bool {
            anchor = location
            source = view
            return true
        }
    }

    @Test func pointerKeyboardAndAccessibilityUseTheRightRow() throws {
        _ = NSApplication.shared
        let source = WindowSidebar()
        var presented: TrackingMenu?
        source.createMenu = { title in
            let menu = TrackingMenu(title: title)
            presented = menu
            return menu
        }
        let frame = NSRect(x: 0, y: 0, width: 240, height: 420)
        let window = WindowPresentation.hiddenWindow(rect: frame, style: .titled)
        window.isReleasedWhenClosed = false
        window.contentViewController = source
        defer { window.close() }
        var events: [(UInt32, UInt32, Double)] = []
        func node(_ id: UInt32, _ kind: Kind, _ props: Props = Props(), _ children: [Element] = []) -> Element {
            Element(id: id, kind: kind, props: props, children: children) { id, event, value, _, _, _ in
                events.append((id, event, value))
            }
        }
        let reveal = node(1, .button, Props(label: "Reveal"))
        let folder = node(2, .sidebarItem, Props(label: "Folder", expanded: false), [
            node(3, .menu, Props(label: "Folder actions"), [reveal]),
            node(4, .sidebarItem, Props(label: "Child")),
        ])
        let inbox = node(5, .sidebarItem, Props(label: "Inbox", selected: true), [
            node(6, .menu, Props(label: "Inbox actions"), [node(7, .button, Props(label: "Archive"))]),
        ])
        let other = node(8, .sidebarItem)
        let group = node(9, .sidebarSection, Props(label: "Mail"), [folder, inbox, other])
        let footer = node(10, .sidebarFooter, Props(height: 56), [node(11, .text, Props(text: "Status"))])
        let sidebar = node(12, .sidebar, Props(), [group, footer])
        source.update(sidebar)
        source.view.layoutSubtreeIfNeeded()
        let scroll = try #require(source.view.subviews.compactMap { $0 as? NSScrollView }.first)
        let outline = try #require(scroll.documentView as? NSOutlineView)
        let bottom = try #require(source.view.subviews.compactMap { $0 as? WindowContent }.first)
        #expect(bottom.frame.height == 56 && outline.selectedRow == 2)

        func center(_ row: Int) -> NSPoint {
            let rect = outline.rect(ofRow: row)
            return NSPoint(x: rect.midX, y: rect.midY)
        }
        func menu(at local: NSPoint) throws -> NSMenu? {
            let event = try #require(NSEvent.mouseEvent(with: .rightMouseDown, location: outline.convert(local, to: nil),
                modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber, context: nil,
                eventNumber: 1, clickCount: 1, pressure: 1))
            return outline.menu(for: event)
        }
        let hit = try #require(try menu(at: center(1)))
        #expect(hit.title == "Folder actions" && outline.selectedRow == 2)
        hit.performActionForItem(at: 0)
        #expect(events.last?.0 == reveal.id)
        #expect(try menu(at: NSPoint(x: 10, y: -10)) == nil)

        let f10 = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .shift,
            timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "\u{f70d}",
            charactersIgnoringModifiers: "\u{f70d}", isARepeat: false, keyCode: 109))
        outline.keyDown(with: f10)
        #expect(presented?.anchor == center(2) && presented?.source === outline)
        #expect(presented?.title == "Inbox actions")
        presented?.performActionForItem(at: 0)
        #expect(events.last?.0 == 7)

        let row = try #require(outline.rowView(atRow: 1, makeIfNecessary: true))
        #expect(row.accessibilityPerformShowMenu())
        #expect(presented?.title == "Folder actions" && presented?.anchor == center(1))
        #expect(outline.selectedRow == 2)
        group.props.disabled = true
        #expect(!row.accessibilityPerformShowMenu())
        hit.performActionForItem(at: 0)
        #expect(events.count == 2)
        group.props.disabled = false
        let item = try #require(outline.item(atRow: 1))
        let heading = try #require(outline.item(atRow: 0))
        #expect(source.outlineView(outline, shouldSelectItem: item))
        #expect(!source.outlineView(outline, shouldSelectItem: heading))
        #expect(!source.outlineView(outline, shouldSelectItem: NSObject()))
        outline.expandItem(item)
        #expect(outline.numberOfRows == 5 && folder.props.expanded == true)
        outline.collapseItem(item)
        #expect(outline.numberOfRows == 4 && folder.props.expanded == false)
        #expect(events.last?.0 == folder.id && events.last?.1 == EventID.toggle.rawValue && events.last?.2 == 0)

        let down = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
            timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "\u{f701}",
            charactersIgnoringModifiers: "\u{f701}", isARepeat: false, keyCode: 125))
        outline.keyDown(with: down)
        #expect(outline.selectedRow == 3 && events.last?.0 == other.id)
        let empty = try #require(outline.view(atColumn: 0, row: 3, makeIfNecessary: true) as? NSTableCellView)
        #expect(empty.textField?.stringValue == "")
        // Source-list cells require heading-specific constraints at creation.
        let archive = try NSKeyedArchiver.archivedData(withRootObject: NSTableCellView(), requiringSecureCoding: false)
        let decoder = try NSKeyedUnarchiver(forReadingFrom: archive)
        #expect(type(of: empty).init(coder: decoder) == nil)

        inbox.props.selected = nil
        footer.props.height = nil
        source.update(sidebar)
        source.view.layoutSubtreeIfNeeded()
        #expect(outline.selectedRow == -1 && bottom.frame.height == 48)
        footer.props.hidden = true
        source.update(sidebar)
        source.view.layoutSubtreeIfNeeded()
        #expect(bottom.frame.height == 0 && bottom.subviews.isEmpty)
        row.prepareForReuse()
        #expect(!row.accessibilityPerformShowMenu())
        #expect(!window.isVisible)
    }
}
#endif
