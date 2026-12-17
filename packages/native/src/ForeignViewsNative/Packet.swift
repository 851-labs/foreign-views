import Foundation
import ForeignViewsModules

enum WireError: Error { case invalid(String) }

// Reads the JS-owned buffer synchronously. Never retain pointers in a view.
struct Reader {
    let data: UnsafeRawBufferPointer
    var index = 0
    var remaining: Int { data.count - index }

    mutating func byte() throws -> UInt8 {
        guard remaining > 0 else { throw WireError.invalid("truncated byte") }
        defer { index += 1 }
        return data[index]
    }
    mutating func u32() throws -> UInt32 {
        guard remaining >= 4 else { throw WireError.invalid("truncated UInt32") }
        defer { index += 4 }
        return UInt32(littleEndian: data.loadUnaligned(fromByteOffset: index, as: UInt32.self))
    }
    mutating func int() throws -> Int { Int(Int32(bitPattern: try u32())) }
    mutating func double() throws -> Double {
        guard remaining >= 8 else { throw WireError.invalid("truncated Float64") }
        let bits = UInt64(littleEndian: data.loadUnaligned(fromByteOffset: index, as: UInt64.self))
        index += 8
        let result = Double(bitPattern: bits)
        guard result.isFinite else { throw WireError.invalid("non-finite number") }
        return result
    }
    mutating func scalar() throws -> CGFloat { CGFloat(try double()) }
    mutating func glass() throws -> GlassShape {
        let v = try scalar()
        return v < 0 ? .capsule : .rect(v)
    }
    mutating func bool() throws -> Bool {
        let value = try byte()
        guard value <= 1 else { throw WireError.invalid("invalid boolean") }
        return value != 0
    }
    mutating func string() throws -> String {
        let count = Int(try u32())
        guard remaining >= count else { throw WireError.invalid("truncated string") }
        defer { index += count }
        let bytes = UnsafeRawBufferPointer(rebasing: data[index..<(index + count)])
        guard let value = String(validating: bytes, as: UTF8.self) else { throw WireError.invalid("UTF-8") }
        return value
    }
    mutating func bytes(limit: Int = .max) throws -> Data {
        let count = Int(try u32())
        guard count <= limit, remaining >= count else { throw WireError.invalid("truncated or oversized data") }
        defer { index += count }
        return Data(UnsafeRawBufferPointer(rebasing: data[index..<(index + count)]))
    }
    mutating func floats() throws -> [Float] {
        let count = Int(try u32())
        guard remaining / 4 >= count else { throw WireError.invalid("truncated floats") }
        var result = [Float](repeating: 0, count: count)
        result.withUnsafeMutableBytes { dest in
            dest.copyMemory(from: UnsafeRawBufferPointer(rebasing: data[index..<(index + count * 4)]))
        }
        index += count * 4
        guard result.allSatisfy(\.isFinite) else { throw WireError.invalid("non-finite float") }
        return result
    }
    mutating func colors() throws -> [Int] {
        let count = Int(try u32())
        guard remaining / 4 >= count else { throw WireError.invalid("truncated colors") }
        return try (0..<count).map { _ in Int(try u32()) }
    }
}

// Creations are postorder. A new node can be claimed once, either by another
// new node or a splice. Existing children can move within their own parent.
// Validate the whole packet before mutating any live SwiftUI objects.
@MainActor
final class Tree {
    let root: Element
    private(set) var elements: [UInt32: Element]
    private let registry: NativeRegistry
    let services = ServiceRequests()
    weak var content: WindowContent?
    var menus: ApplicationMenus?
    private let allowsMenus: Bool

    init(registry: NativeRegistry = NativeRegistry(), allowsMenus: Bool = true, sink: @escaping ElementSink) {
        self.allowsMenus = allowsMenus
        self.registry = registry
        root = Element(id: 0, kind: .root, sink: sink)
        elements = [0: root]
    }

    // The host decides which raw tags are linked into this build.
    func apply(_ data: UnsafeRawBufferPointer, supports: (Kind) -> Bool = \.isAvailable) throws {
        var reader = Reader(data: data)
        guard try reader.u32() == schemaVersion else { throw WireError.invalid("schema mismatch — rebuild the Swift package") }
        let commands = Int(try reader.u32())
        guard commands <= reader.remaining / 5, commands <= 500_000 else { throw WireError.invalid("op count") }

        var created: [UInt32: Element] = [:]
        var available: Set<UInt32> = []
        var patches: [(Element, Props, NativeRecipe?)] = []
        var edits: [(Element, Range<Int>, [Element])] = []
        var removed: [Element] = []
        var operations: [(Element, NativeRecipe.Operation)] = []
        var menu: (owner: Element, spec: MenuSpec)?
        var clearedMenu: Element?
        var nextRoots: [Element]?
        #if !FV_OMIT_NAVIGATION
        var navigationEdits: [UInt32: [Element]] = [:]
        #endif
        func stageMenu(_ el: Element, _ value: String?) throws {
            if let value {
                guard allowsMenus else { throw WireError.invalid("Swift owns the menus for an embedded view") }
                guard menu == nil else { throw WireError.invalid("multiple menu owners") }
                menu = (el, try MenuSpec.decode(value))
            } else { clearedMenu = el }
        }
        var deferred: [UInt32: Int] = [:]
        var patched: Set<UInt32> = [], edited: Set<UInt32> = []

        for _ in 0..<commands {
            let operation = try reader.byte()
            let id = try reader.u32()
            switch operation {
            case 1:
                guard elements[id] == nil, created[id] == nil,
                      let kind = Kind(rawValue: try reader.byte()), kind != .root
                else { throw WireError.invalid("node kind or ID") }
                guard supports(kind) else {
                    throw WireError.invalid("view \(kind) unavailable, rebuild with --all-native")
                }
                var props = Props()
                try props.apply(&reader)
                try validate(kind, props)
                let count = Int(try reader.u32())
                guard count <= available.count else { throw WireError.invalid("child count") }
                var children: [Element] = []
                children.reserveCapacity(count)
                for _ in 0..<count {
                    let child = try reader.u32()
                    guard available.remove(child) != nil, let el = created[child] else {
                        throw WireError.invalid("duplicate or missing new child")
                    }
                    children.append(el)
                }
                #if !FV_OMIT_NAVIGATION
                try validateWindowChildren(kind, children)
                #endif
                let element = Element(id: id, kind: kind, props: props, children: children, sink: root.sink)
                #if DEBUG
                element.inspecting = root.inspecting
                #endif
                if kind == .native {
                    let recipe = try registry.prepare(props, previous: nil)
                    guard recipe.acceptsChildren || children.isEmpty else { throw WireError.invalid("native leaf") }
                    try recipe.validateSlots(children)
                    element.recipe = recipe
                }
                if props.menuBar != nil { try stageMenu(element, props.menuBar) }
                created[id] = element
                available.insert(id)
            case 2:
                guard let el = elements[id], id != 0, patched.insert(id).inserted else {
                    throw WireError.invalid("unknown or repeated patch")
                }
                var props = el.props
                try props.apply(&reader)
                try validate(el.kind, props)
                var recipe: NativeRecipe?
                if el.kind == .native {
                    guard props.nativeType == el.props.nativeType else { throw WireError.invalid("native type change") }
                    recipe = try registry.prepare(props, previous: el.recipe)
                }
                if props.menuBar != el.props.menuBar { try stageMenu(el, props.menuBar) }
                patches.append((el, props, recipe))
            case 3:
                guard let parent = elements[id], edited.insert(id).inserted else {
                    throw WireError.invalid("unknown or repeated splice")
                }
                let start = Int(try reader.u32()), delete = Int(try reader.u32()), insert = Int(try reader.u32())
                guard start + delete <= parent.children.count, insert <= reader.remaining / 4,
                      insert <= delete + available.count else { throw WireError.invalid("splice range") }
                let newCount = parent.children.count - delete + insert
                if parent.recipe?.acceptsChildren == false && newCount != 0 { throw WireError.invalid("native leaf") }
                if content != nil && parent === root && newCount > 1 { throw WireError.invalid("multiple window roots") }
                let range = start..<(start + delete)
                var moved = Set(parent.children[range].map(\.id))
                var additions: [Element] = []
                additions.reserveCapacity(insert)
                for _ in 0..<insert {
                    let child = try reader.u32()
                    if available.remove(child) != nil, let el = created[child] { additions.append(el) }
                    else if moved.remove(child) != nil, let el = elements[child] { additions.append(el) }
                    else { throw WireError.invalid("invalid child reference") }
                }
                #if !FV_OMIT_NAVIGATION
                if parent === root || parent.kind.isWindowDeclaration || parent.kind == .menu || additions.contains(where: { $0.kind.isWindowDeclaration }) {
                    var proposed = parent.children
                    proposed.replaceSubrange(range, with: additions)
                    try validateWindowChildren(parent.kind, proposed)
                    navigationEdits[id] = proposed
                }
                #endif
                if let recipe = parent.recipe, !recipe.slotNames.isEmpty {
                    guard newCount == recipe.slotNames.count else { throw WireError.invalid("native slot count") }
                    var proposed = parent.children
                    proposed.replaceSubrange(range, with: additions)
                    try recipe.validateSlots(proposed)
                }
                for child in moved { if let el = elements[child] { removed.append(el) } }
                if parent === root {
                    var roots = parent.children
                    roots.replaceSubrange(range, with: additions)
                    nextRoots = roots
                }
                edits.append((parent, range, additions))
            case 4:
                // Only already-mounted handles can receive commands. The factory
                // never changes for a live handle, even in a mixed update.
                guard let element = elements[id], let prepare = element.recipe?.prepareCommand else {
                    throw WireError.invalid("missing native command target")
                }
                if element.projection == nil {
                    let count = (deferred[id] ?? element.pendingCommands?.count ?? 0) + 1
                    guard count <= 64 else { throw WireError.invalid("too many commands for a deferred view") }
                    deferred[id] = count
                }
                let operation = try prepare(reader.bytes(limit: 65536))
                operations.append((element, operation))
            case 5, 6:
                // Calls and cancellation are standalone messages. They are
                // never retried with a view commit or mixed into a transaction.
                guard commands == 1, id != 0, root.live else { throw WireError.invalid("invalid service packet") }
                if operation == 6 {
                    guard reader.remaining == 0 else { throw WireError.invalid("trailing cancellation bytes") }
                    services.cancel(id)
                    return
                }
                // Three lengths, up to 127 bytes for the ID and a 32-byte stamp.
                guard reader.remaining <= NativeServiceOperation.limit + 12 + 127 + 32 else {
                    throw WireError.invalid("oversized service request")
                }
                let name = try reader.string(), stamp = try reader.string()
                let input = try reader.bytes(limit: NativeServiceOperation.limit)
                guard reader.remaining == 0 else { throw WireError.invalid("trailing request bytes") }
                let service = try registry.service(name, contract: stamp)
                try services.start(id, service: service, input: input, root: root)
                return
            default: throw WireError.invalid("unknown operation")
            }
        }
        guard available.isEmpty, reader.remaining == 0 else { throw WireError.invalid("orphan or trailing bytes") }
        // A menu belongs to the one top-level element. Check the final
        // ownership before changing either the AppKit bar or the content.
        let roots = nextRoots ?? root.children
        if let menu, roots.count != 1 || roots.first !== menu.owner {
            throw WireError.invalid("menu must belong to the single window root")
        }
        #if !FV_OMIT_NAVIGATION
        if let window = roots.first, window.kind == .splitView, !navigationEdits.isEmpty || nextRoots != nil {
            try validateWindowCommands(window, edits: navigationEdits)
        }
        #endif
        let oldOwner = root.children.first
        let wasOwner = oldOwner?.props.menuBar != nil
        if wasOwner, clearedMenu == nil, roots.count > 1, roots.contains(where: { $0 === oldOwner }) {
            throw WireError.invalid("menu requires a single window root")
        }
        let uninstall = wasOwner && (clearedMenu != nil || roots.first !== oldOwner)
        for (id, el) in created { elements[id] = el }
        for (el, props, recipe) in patches {
            if el.props != props { el.props = props }
            el.recipe = recipe
            recipe?.bindings?.commit()
        }
        for (el, range, children) in edits { el.children.replaceSubrange(range, with: children) }
        while let el = removed.popLast() {
            el.dispose()
            elements.removeValue(forKey: el.id)
            removed.append(contentsOf: el.children)
        }
        for (el, _, _) in patches where el.live { el.projection?.update(el) }
        for (el, _, _) in edits where el.live {
            if el === root { content?.install(root.children.first?.project(owner: content?.owner).view) }
            else { el.projection?.updateChildren(el) }
        }
        #if !FV_OMIT_NAVIGATION
        // Reconcile once, after the entire packet. Typing in a pane or
        // ticking an animation doesn't walk the toolbar or the outline.
        if let window = roots.first, window === oldOwner, let navigation = window.projection?.navigation {
            navigation.refresh(window, patched: patched, edited: edited)
        }
        #endif
        if let menu { menus?.install(menu.spec, for: menu.owner) }
        else if uninstall { menus?.install(nil, for: nil) }
        for (element, perform) in operations where element.live {
            if let control = element.projection?.control { perform(control) }
            else {
                if element.pendingCommands == nil { element.pendingCommands = [] }
                element.pendingCommands?.append(perform)
            }
        }
    }

    func dispose() {
        services.dispose()
        menus?.install(nil, for: nil)
        menus = nil
        for el in elements.values { el.dispose() }
        content?.install(nil)
        elements.removeAll()
        root.children.removeAll()
    }

    private func validate(_ kind: Kind, _ p: Props) throws {
        if kind.isWindowDeclaration {
            #if FV_OMIT_NAVIGATION
            throw WireError.invalid("window controls unavailable, rebuild with --all-native")
            #else
            guard allowsMenus else { throw WireError.invalid("the embedding app owns its window") }
            let dimensions = [p.width, p.minWidth, p.maxWidth, p.height]
            guard dimensions.allSatisfy({ (0...1_000_000).contains($0 ?? 0) }),
                  (p.minWidth ?? 0) <= (p.maxWidth ?? 1_000_000) else {
                throw WireError.invalid("invalid window control dimensions")
            }
            #endif
        }
        if kind != .native && (p.nativeType != nil || p.nativeConfig != nil || p.nativeData != nil) {
            throw WireError.invalid("module data on a non-module")
        }
        if kind == .native {
            let sizes = [p.width, p.height, p.minWidth, p.minHeight, p.maxWidth, p.maxHeight]
            guard sizes.allSatisfy({ ($0 ?? 0) >= 0 }), (0...1).contains(p.opacity ?? 1) else {
                throw WireError.invalid("invalid module layout")
            }
        }
        if kind == .slider && (p.min ?? 0) >= (p.max ?? 1) { throw WireError.invalid("slider range") }
        if kind == .list {
            guard (p.itemCount ?? -1) >= 0, (p.first ?? 0) >= 0, (p.rowHeight ?? 0) >= 1 else {
                throw WireError.invalid("invalid list extent")
            }
        }
        if kind == .metal {
            if let offset = p.orbitOffset {
                guard (0...14).contains(offset), (p.uniforms?.count ?? 0) >= offset + 2 else {
                    throw WireError.invalid("invalid orbit uniform pair")
                }
            }
            if let pixels = p.pixels {
                guard let w = p.texWidth, let h = p.texHeight, (1...16384).contains(w), (1...16384).contains(h),
                      pixels.count == w*h else { throw WireError.invalid("invalid texture") }
            }
            guard (p.particles?.count ?? 0) % 4 == 0 else { throw WireError.invalid("invalid point buffer") }
        }
        if kind == .mesh {
            let w = p.columns ?? 0, n = p.colors?.count ?? 0
            guard w >= 2, n >= 2*w, n % w == 0, p.coordinates?.count == n*8 else { throw WireError.invalid("mesh") }
        }
    }
}
