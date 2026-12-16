extension Kind {
    var isWindowDeclaration: Bool {
        switch self {
        case .splitView, .splitPane, .sidebar, .sidebarSection, .sidebarItem, .sidebarFooter, .toolbar, .toolbarGroup: true
        default: false
        }
    }
}

#if !FV_OMIT_NAVIGATION
// Check the proposed tree before committing any mutations to AppKit.
@MainActor func validateWindowChildren(_ kind: Kind, _ children: [Element]) throws {
    func only(_ allowed: Kind...) -> Bool { children.allSatisfy { allowed.contains($0.kind) } }
    func count(_ kind: Kind) -> Int { children.count { $0.kind == kind } }
    let valid: Bool
    switch kind {
    case .root:
        valid = !children.contains { $0.kind.isWindowDeclaration } || (children.count == 1 && children.first?.kind == .splitView)
    case .splitView:
        valid = only(.toolbar, .sidebar, .splitPane) && count(.toolbar) <= 1 && count(.sidebar) <= 1 && count(.splitPane) > 0
    case .splitPane, .sidebarFooter:
        valid = children.count == 1 && !children[0].kind.isWindowDeclaration
    case .toolbar:
        valid = only(.button, .menu, .toolbarGroup, .spacer, .divider, .field) && count(.field) <= 1
    case .toolbarGroup:
        valid = only(.button, .menu)
    case .sidebar:
        valid = only(.sidebarSection, .sidebarItem, .sidebarFooter) && count(.sidebarFooter) <= 1
    case .sidebarSection:
        valid = only(.sidebarItem)
    case .sidebarItem:
        valid = only(.sidebarItem, .menu) && count(.menu) <= 1
    default:
        valid = !children.contains { $0.kind.isWindowDeclaration }
    }
    guard valid else { throw WireError.invalid("invalid children for \(kind) in window layout") }
}

@MainActor func validateWindowCommands(_ window: Element, edits: [UInt32: [Element]]) throws {
    let columns = edits[window.id] ?? window.children
    let count = columns.count { $0.kind == .sidebar || $0.kind == .splitPane }
    var pending = columns
    while let node = pending.popLast() {
        let children = edits[node.id] ?? node.children
        switch node.kind {
        case .toolbar:
            guard children.count(where: { $0.kind == .divider }) < count else {
                throw WireError.invalid("toolbar divider has no split boundary")
            }
        case .menu:
            guard children.allSatisfy({ $0.kind == .button || $0.kind == .divider || $0.kind == .menu }) else {
                throw WireError.invalid("window menu accepts only buttons, submenus and dividers")
            }
        case .sidebar, .sidebarSection, .sidebarItem, .toolbarGroup: break
        default: continue // Never visit the content or footer view trees.
        }
        pending.append(contentsOf: children)
    }
}
#endif
