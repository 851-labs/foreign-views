#if !FV_OMIT_NAVIGATION
import AppKit
import SwiftUI

extension Element {
    /// The split item defines both the minimum and maximum pane width. A
    /// short SwiftUI label must not cap the window at its intrinsic size.
    func inPane(_ owner: NSViewController) -> NSView {
        let view = project(owner: owner).view
        if let host = view as? NSHostingView<NativeView> { host.sizingOptions = [] }
        return view
    }
}

/// One controller per SplitView. Keep AppKit's pane controllers alive across
/// commits, including when React replaces the content of just one pane.
@MainActor final class WindowNavigation: NSViewController {
    let split = NSSplitViewController()
    private(set) lazy var bar = WindowToolbar(split: split.splitView)
    private var members: [UInt32: NSSplitViewItem] = [:]
    private var order: [UInt32] = []
    private var chrome: Set<UInt32> = []
    private var observation: NSKeyValueObservation?
    private var syncing = false
    private var detached = false
    private var widths: [CGFloat?] = []
    private var pendingSizing = false
    private var hasBar = false

    override func loadView() {
        let host = NavigationHost(frame: NSRect(x: 0, y: 0, width: 1000, height: 720))
        addChild(split)
        split.splitView.isVertical = true
        split.splitView.dividerStyle = .thin
        split.view.frame = host.bounds
        split.view.translatesAutoresizingMaskIntoConstraints = false
        host.addSubview(split.view)
        NSLayoutConstraint.activate([
            split.view.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            split.view.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            split.view.topAnchor.constraint(equalTo: host.topAnchor),
            split.view.bottomAnchor.constraint(equalTo: host.bottomAnchor),
        ])
        host.didMove = { [weak self] in self?.connect() }
        host.shortcut = { [weak self] in self?.bar.handle($0) ?? false }
        view = host
    }

    func refresh(_ root: Element, patched: Set<UInt32>, edited: Set<UInt32>) {
        if !chrome.isDisjoint(with: patched) || !chrome.isDisjoint(with: edited) { update(root) }
    }

    private func track(_ element: Element) {
        chrome.insert(element.id)
        if element.kind == .splitPane || element.kind == .sidebarFooter { return }
        for child in element.children { track(child) }
    }

    func update(_ root: Element) {
        guard !detached else { return }
        syncing = true
        defer { syncing = false }
        chrome.removeAll(keepingCapacity: true)
        track(root)
        let sidebar = root.children.first { $0.kind == .sidebar }
        let panes = root.children.filter { $0.kind == .splitPane }
        let columns = (sidebar.map { [$0] } ?? []) + panes
        let next = columns.map(\.id)
        let changed = order != next
        if changed {
            // A tracking separator references a live divider by index.
            // Unhook it before its divider can disappear.
            bar.clearItems()
            observation = nil
            for id in order.reversed() where !next.contains(id) {
                if let item = members.removeValue(forKey: id) { split.removeSplitViewItem(item) }
            }
        }
        for (index, node) in columns.enumerated() {
            let isSidebar = node.kind == .sidebar
            let last = index == columns.count - 1
            let item: NSSplitViewItem
            if let old = members[node.id] {
                item = old
            } else if isSidebar {
                item = NSSplitViewItem(sidebarWithViewController: WindowSidebar())
                item.canCollapse = true
                item.allowsFullHeightLayout = true
                item.titlebarSeparatorStyle = .none
            } else {
                let pane = WindowPane()
                item = last ? NSSplitViewItem(viewController: pane) : NSSplitViewItem(contentListWithViewController: pane)
                item.titlebarSeparatorStyle = .line
            }
            members[node.id] = item
            let p = node.props
            let lower = p.minWidth ?? min(p.maxWidth ?? .greatestFiniteMagnitude, isSidebar ? 140 : 80)
            // Clear a previous cap before raising the minimum past it.
            if item.minimumThickness != lower || item.maximumThickness != (p.maxWidth ?? NSSplitViewItem.unspecifiedDimension) {
                item.maximumThickness = NSSplitViewItem.unspecifiedDimension
                item.minimumThickness = lower
                if let max = p.maxWidth { item.maximumThickness = max }
            }
            item.holdingPriority = .init(last ? 240 : isSidebar ? 261 : 259)
            if changed && (index >= split.splitViewItems.count || split.splitViewItems[index] !== item) {
                if split.splitViewItems.contains(item) { split.removeSplitViewItem(item) }
                split.insertSplitViewItem(item, at: index)
            }
            if let source = item.viewController as? WindowSidebar {
                source.update(node)
                if let collapsed = p.collapsed, collapsed != item.isCollapsed {
                    item.isCollapsed = collapsed
                }
                if observation == nil {
                    observation = item.observe(\.isCollapsed, options: [.new]) { [weak self, weak node] _, _ in
                        MainActor.assumeIsolated {
                            guard let self, !self.syncing, let node, let item = self.members[node.id] else { return }
                            let flag = item.isCollapsed
                            if node.props.collapsed != nil { node.props.collapsed = flag }
                            node.emit(.toggle, flag ? 1 : 0)
                        }
                    }
                }
            } else if let pane = item.viewController as? WindowPane {
                pane.install(node.children.first?.inPane(pane))
            }
        }
        order = next
        let desired = columns.map { $0.props.width }
        if changed || widths != desired {
            widths = desired
            pendingSizing = true
        }
        let toolbar = root.children.first { $0.kind == .toolbar && $0.props.hidden != true }
        hasBar = toolbar != nil
        if let toolbar { bar.update(toolbar) }
        else { bar.detach(); bar.clearItems() }
        connect()
    }

    private func connect() {
        guard !detached, let window = view.window else { bar.detach(); return }
        if hasBar { bar.attach(to: window) }
        if pendingSizing {
            view.needsLayout = true
            DispatchQueue.main.async { [weak self] in self?.sizeColumns() }
        }
    }

    override func viewDidLayout() {
        super.viewDidLayout()
        sizeColumns()
    }

    private func sizeColumns() {
        let panes = split.splitView
        guard !detached, pendingSizing, view.window != nil, panes.bounds.width > 0,
              panes.arrangedSubviews.count == widths.count, widths.count > 1 else { return }
        pendingSizing = false
        for index in 0..<(widths.count - 1) {
            let column = panes.arrangedSubviews[index]
            guard !split.splitViewItems[index].isCollapsed, let width = widths[index] else { continue }
            panes.setPosition(column.frame.minX + width, ofDividerAt: index)
        }
    }

    func dismantle() {
        guard !detached else { return }
        detached = true
        observation = nil
        bar.detach()
        bar.clearItems()
        for item in split.splitViewItems.reversed() { split.removeSplitViewItem(item) }
        members.removeAll()
        split.view.removeFromSuperview()
        split.removeFromParent()
    }
}

private final class NavigationHost: NSView {
    var didMove: (() -> Void)?
    var shortcut: ((NSEvent) -> Bool)?
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        didMove?()
    }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        shortcut?(event) == true || super.performKeyEquivalent(with: event)
    }
}
private final class WindowPane: NSViewController {
    private weak var content: NSView?
    override func loadView() {
        view = NSView(frame: NSRect(x: 0, y: 0, width: 350, height: 700))
    }
    func install(_ child: NSView?) {
        if content === child { return }
        content?.removeFromSuperview()
        content = child
        guard let child else { return }
        child.translatesAutoresizingMaskIntoConstraints = false
        child.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        child.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
        view.addSubview(child)
        NSLayoutConstraint.activate([
            child.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            child.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            child.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            child.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
    }
}
#endif
