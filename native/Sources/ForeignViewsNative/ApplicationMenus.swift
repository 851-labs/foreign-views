import AppKit

struct MenuSpec: Decodable {
    struct Item: Decodable {
        let title: String
        let id, key: String?
        let modifiers: Int?
        let disabled, checked: Bool?
        let items: [Item?]?
    }
    let generation: Int
    let menus: [Item]

    static func decode(_ text: String) throws -> Self {
        guard text.utf8.count <= 128 * 1024 else { throw WireError.invalid("menu size") }
        let value = try JSONDecoder().decode(Self.self, from: Data(text.utf8))
        guard (1...9_007_199_254_740_991).contains(value.generation), (1...16).contains(value.menus.count)
        else { throw WireError.invalid("menu header") }
        var names: Set<String> = ["Edit", "Window"]
        var shortcuts: Set<String> = ["0:q","0:w","0:m","0:x","0:c","0:v","0:a","0:z","1:z"]
        var ids: Set<String> = []
        var count = 0
        func validate(_ item: Item, depth: Int) throws {
            guard item.title.utf16.count <= 160,
                  !item.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !item.title.utf8.contains(where: { $0 < 32 || $0 == 127 })
            else { throw WireError.invalid("menu title") }
            if depth == 0 {
                guard item.items != nil, names.insert(item.title).inserted else { throw WireError.invalid("menu name") }
            }
            if let children = item.items {
                count += children.count
                guard depth <= 5, count <= 256, !children.isEmpty, item.id == nil, item.key == nil,
                      item.modifiers == nil, item.disabled == nil, item.checked == nil
                else { throw WireError.invalid("submenu") }
                for case let child? in children { try validate(child, depth: depth + 1) }
                return
            }
            guard let id = item.id, id.wholeMatch(of: /[A-Za-z][A-Za-z0-9_.-]{0,95}/) != nil,
                  ids.insert(id).inserted, item.disabled != nil, item.checked != nil
            else { throw WireError.invalid("menu command") }
            if let key = item.key {
                guard key.utf8.count == 1, "abcdefghijklmnopqrstuvwxyz0123456789,./=[]-".contains(key),
                      let flags = item.modifiers, (0...7).contains(flags),
                      shortcuts.insert("\(flags):\(key)").inserted
                else { throw WireError.invalid("menu shortcut") }
            } else if item.modifiers != nil { throw WireError.invalid("modifier without key") }
        }
        for item in value.menus { try validate(item, depth: 0) }
        return value
    }
}

/// Each menu entry has one target on the main actor. AppKit can validate the
/// current state and route keyboard shortcuts without entering JavaScript.
@MainActor final class ApplicationMenus: NSObject {
    let bar = NSMenu()
    private let edit = NSMenu(title: "Edit")
    private let window = NSMenu(title: "Window")
    private var custom: [NSMenuItem] = []
    private var commands: [String: NSMenuItem] = [:]
    private weak var owner: Element?
    private var generation = 0
    private let close: () -> Void

    init(title: String, close: @escaping () -> Void) {
        self.close = close
        super.init()
        let main = NSMenu(title: title)
        main.addItem(withTitle: "Quit \(title)", action: #selector(closeWindow), keyEquivalent: "q").target = self
        bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = main
        edit.addItem(withTitle: "Undo", action: NSSelectorFromString("undo:"), keyEquivalent: "z")
        edit.addItem(withTitle: "Redo", action: NSSelectorFromString("redo:"), keyEquivalent: "z")
            .keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        for (name, key) in [("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            let action = NSSelectorFromString(name == "Select All" ? "selectAll:" : name.lowercased() + ":")
            edit.addItem(withTitle: name, action: action, keyEquivalent: key)
        }
        bar.addItem(withTitle: edit.title, action: nil, keyEquivalent: "").submenu = edit
        window.addItem(withTitle: "Close", action: #selector(closeWindow), keyEquivalent: "w").target = self
        window.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        bar.addItem(withTitle: window.title, action: nil, keyEquivalent: "").submenu = window
    }

    @objc private func closeWindow() { close() }

    func install(_ spec: MenuSpec?, for element: Element?) {
        for item in custom { bar.removeItem(item) }
        custom.removeAll()
        commands.removeAll()
        owner = element
        guard let spec, element != nil else { return }
        generation = spec.generation
        for group in spec.menus {
            let index: Int
            switch group.title {
            case "File": index = 1
            case "Help": index = bar.numberOfItems
            default: index = bar.indexOfItem(withSubmenu: window)
            }
            let parent = bar.insertItem(withTitle: group.title, action: nil, keyEquivalent: "", at: index)
            parent.submenu = submenu(group)
            custom.append(parent)
        }
    }

    private func submenu(_ group: MenuSpec.Item) -> NSMenu {
        let menu = NSMenu(title: group.title)
        menu.autoenablesItems = false
        for child in group.items ?? [] {
            guard let child else { menu.addItem(.separator()); continue }
            if let id = child.id {
                let item = menu.addItem(withTitle: child.title, action: #selector(invoke(_:)), keyEquivalent: child.key ?? "")
                item.target = self
                item.representedObject = id
                item.isEnabled = child.disabled != true
                item.state = child.checked == true ? .on : .off
                if let flags = child.modifiers {
                    var mask: NSEvent.ModifierFlags = .command
                    if flags & 1 != 0 { mask.insert(.shift) }
                    if flags & 2 != 0 { mask.insert(.option) }
                    if flags & 4 != 0 { mask.insert(.control) }
                    item.keyEquivalentModifierMask = mask
                }
                commands[id] = item
            } else {
                menu.addItem(withTitle: child.title, action: nil, keyEquivalent: "").submenu = submenu(child)
            }
        }
        return menu
    }

    @objc private func invoke(_ sender: NSMenuItem) {
        guard sender.isEnabled, let id = sender.representedObject as? String, commands[id] === sender else { return }
        owner?.emit(.menuCommand, Double(generation), text: id)
    }
}
