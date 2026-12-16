import ForeignViewsModules
import AppKit
import Foundation
import SwiftUI
import Testing
@testable import ForeignViewsNative

private func le(_ value: UInt32) -> [UInt8] { withUnsafeBytes(of: value.littleEndian, Array.init) }
private func number(_ x: Double) -> [UInt8] { withUnsafeBytes(of: x.bitPattern.littleEndian, Array.init) }

private func text(_ s: String) -> [UInt8] {
    [FieldID.text.rawValue] + le(UInt32(s.utf8.count)) + Array(s.utf8)
}
private func ids(_ values: [UInt32]) -> [UInt8] {
    le(UInt32(values.count)) + values.flatMap(le)
}
private func fields(_ list: [[UInt8]]) -> [UInt8] { [UInt8(list.count)] + list.flatMap { $0 } }
private func create(_ id: UInt32, _ kind: Kind, _ properties: [[UInt8]] = [], _ children: [UInt32] = []) -> [UInt8] {
    var op = [UInt8(1)] + le(id) + [kind.rawValue]
    op += fields(properties)
    return op + ids(children)
}
private func patch(_ id: UInt32, _ properties: [[UInt8]]) -> [UInt8] {
    [2] + le(id) + fields(properties)
}
private func splice(_ parent: UInt32, _ first: UInt32, _ remove: UInt32, _ children: [UInt32]) -> [UInt8] {
    var op = [UInt8(3)] + le(parent)
    op += le(first) + le(remove)
    return op + ids(children)
}
private func packet(_ ops: [UInt8]...) -> [UInt8] {
    le(schemaVersion) + le(UInt32(ops.count)) + ops.flatMap { $0 }
}
@MainActor private func apply(_ input: [UInt8], to tree: Tree) throws {
    try input.withUnsafeBytes { try tree.apply($0) }
}
@MainActor private func mounted() throws -> Tree {
    let tree = Tree { _,_,_,_,_,_ in }
    try apply(packet(
        create(1,.text,[text("Joël\0🌊"), [FieldID.size.rawValue] + number(15)]),
        create(2,.button),
        create(3,.vstack,[],[1,2]),
        splice(0,0,0,[3])
    ), to: tree)
    return tree
}

@Test @MainActor func nativeIdentityAndLifetime() throws {
    #expect(uiVersion() == schemaVersion)
    let tree = try mounted()
    let label = try #require(tree.elements[1])
    let group = try #require(tree.elements[3])
    #expect(label.props.text == "Joël\0🌊")
    #expect(label.props.size == 15)
    let packet1 = packet(
        create(4,.symbol),
        splice(3,0,2,[2,4,1]),
        patch(1, [text("Updated"),[FieldID.size.rawValue | 128]])
    )
    try apply(packet1, to: tree)
    #expect(group.children.map(\.id) == [2,4,1])
    #expect(group.children.last === label)
    #expect(label.props.text == "Updated")
    #expect(label.props.size == nil)
    try apply(packet(splice(0,0,1,[])), to: tree)
    #expect(tree.elements.count == 1)
    #expect(!group.live)
    #expect(!label.live)
}

@Test @MainActor func allTruncatedPrefixesFailAtomically() throws {
    let tree = try mounted()
    let bytes = packet(patch(1, [text("new")]), create(5,.text), splice(3,0,2,[1,5]))
    for length in 0..<bytes.count {
        let truncated = Array(bytes.prefix(length))
        #expect(throws: WireError.self) { try apply(truncated, to: tree) }
    }
    #expect(tree.elements.count == 4)
    #expect(tree.elements[1]?.props.text == "Joël\0🌊")
    #expect(tree.elements[3]?.children.map(\.id) == [1,2])
    try apply(bytes, to: tree)
    #expect(tree.elements[1]?.props.text == "new")
    #expect(tree.elements[2] == nil)
}

@Test @MainActor func invalidEdgesFieldsAndFloatsAreRejected() throws {
    let tree = try mounted()
    let malformed = [
        le(schemaVersion ^ 1) + le(0), packet() + [7],
        packet(create(1,.text)), packet(create(12,.text)), packet(create(5,.root)),
        packet(patch(0,[text("root")])), packet(patch(12,[text("unknown")])),
        packet(patch(1,[[127]])), packet(patch(1,[[FieldID.hidden.rawValue,2]])),
        packet(patch(1,[[FieldID.size.rawValue] + number(.nan)])),
        packet(patch(1,[[FieldID.text.rawValue] + le(1) + [255]])),
        packet(patch(1,[text("a")]),patch(1,[text("b")])),
        packet(splice(3,0,0,[1])), packet(splice(3,0,2,[1,1])),
        packet(splice(0,0,1,[1])), packet(splice(3,100,0,[])),
        packet(create(12,.mesh),splice(3,0,0,[12])),
        packet(create(12,.slider,[[FieldID.max.rawValue] + number(0)]),splice(3,0,0,[12])),
        packet(create(10,.metal,[[FieldID.pixels.rawValue] + le(1) + [42]]),splice(0,0,0,[10])),
        packet(create(11,.metal,[[FieldID.particles.rawValue] + le(1) + le(0)]),splice(0,0,0,[11])),
    ]
    for bytes in malformed {
        #expect(throws: WireError.self) { try apply(bytes, to: tree) }
    }
    #expect(tree.elements.count == 4)
    #expect(tree.elements[3]?.children.map(\.id) == [1,2])
}

@Test func listGeometry() {
    #expect(Page(top: -400, height: 530, stride: 39) == Page())
    #expect(Page(top: 39*100, height: 530, stride: 39) == Page(first: 80, count: 64))
    #expect(Page(top: 39*9990, height: 3900, stride: 39).count == 148)
}

@Test func unalignedNumericArrays() throws {
    var bytes: [UInt8] = [123]
    bytes += le(2)
    bytes += le(Float(1.125).bitPattern) + le(Float(-0.5).bitPattern)
    bytes += le(2) + [0,255]
    try bytes.withUnsafeBytes { pointer in
        var reader = Reader(data: pointer)
        _ = try reader.byte()
        let values = try reader.floats()
        let raw = try reader.bytes()
        #expect(values == [1.125,-0.5])
        #expect(raw == Data([0,255]))
        #expect(reader.remaining == 0)
    }
}

@MainActor private final class ProbeControl: NativeComponent {
    struct Options: Decodable { let amount: Int }
    enum Command: Decodable {
        case increment(Int), reset
        init(from decoder: Decoder) throws {
            let call = try NativeCall(decoder)
            switch call.name {
            case "increment": self = .increment(try call.value(Int.self))
            case "reset":
                try call.noValue()
                self = .reset
            default: throw NativeModuleError.invalidCommand
            }
        }
    }
    var history = [Int]()
    func perform(_ command: Command) {
        switch command {
        case let .increment(n): history.append((history.last ?? received.last ?? 0) + n)
        case .reset: history.append(0)
        }
    }
    let view: NSView = NSTextField(labelWithString: "")
    let context: NativeContext
    var received = [Int]()
    var stops = 0
    init(context: NativeContext) { self.context = context }
    func update(_ state: Options) { received.append(state.amount) }
    func dismantle() { stops += 1 }
}

private func field(_ key: FieldID, _ value: String) -> [UInt8] {
    [key.rawValue] + le(UInt32(value.utf8.count)) + Array(value.utf8)
}

@Test @MainActor func modulePacketsAreTransactionalAndRetainOnlyLiveObjects() throws {
    let registry = NativeRegistry()
    try registry.register("test.probe@1", ProbeControl.self)
    #expect(throws: WireError.self) { try registry.register("test.probe@1", ProbeControl.self) }
    #expect(throws: WireError.self) { try registry.register("test.probe", ProbeControl.self) }
    let tree = Tree(registry: registry) { _,_,_,_,_,_ in }
    let content = WindowContent()
    tree.content = content
    let name = field(.nativeType, "test.probe@1")
    let unknown = field(.nativeType, "test.probe@2")
    let one = field(.nativeConfig, #"{"amount":1}"#)
    let two = field(.nativeConfig, #"{"amount":2}"#)
    let invalid = field(.nativeConfig, #"{"amount":"oops"}"#)
    let attach = splice(0,0,0,[1])
    for broken in [
        packet(create(1,.native,[unknown,one]),attach),
        packet(create(1,.native,[name,invalid]),attach),
        packet(create(1,.native,[name,one]),create(2,.text),splice(0,0,0,[1,2])),
        packet(create(2,.text),create(1,.native,[name,one],[2]),attach),
        packet(create(1,.native,[name,one]),attach) + [0],
    ] {
        #expect(throws: (any Error).self) { try apply(broken, to: tree) }
        #expect(content.subviews.isEmpty)
        #expect(tree.elements.count == 1)
    }
    try apply(packet(create(1,.native,[name,one]),attach), to: tree)
    let probe = try #require(tree.elements[1]?.projection?.control as? ProbeControl)
    #expect(probe.received == [1])
    #expect(probe.context.isMounted)
    #expect(content.subviews.first === probe.view)
    for broken in [
        packet(patch(1,[unknown])),
        packet(patch(1,[invalid])),
        packet(patch(1,[two]),create(2,.text),splice(1,0,0,[2])),
        packet(patch(1,[two]),patch(2,[invalid])),
    ] {
        #expect(throws: (any Error).self) { try apply(broken, to: tree) }
        #expect(probe.received == [1])
        #expect(probe.stops == 0)
    }
    try apply(packet(patch(1,[two])), to: tree)
    #expect(content.subviews.first === probe.view)
    #expect(probe.received == [1,2])
    try apply(packet(splice(0,0,1,[])), to: tree)
    #expect(!probe.context.isMounted)
    #expect(content.subviews.isEmpty)
    #expect(probe.stops == 1)
    tree.dispose()
    #expect(probe.stops == 1)
}

// A slot is a layout-free group, so changing its number of descendants cannot
// steal content from the next argument to a generated SwiftUI component.
private enum SlotPanel: NativeSwiftComponent {
    struct Options: Decodable { }
    static let acceptsChildren = true
    static let slotNames = ["heading", "detail"]
    static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> some SwiftUI.View {
        SwiftUI.GroupBox { children.content(at: 1) } label: { children.content(at: 0) }
    }
}

@Test @MainActor func namedSlotsRejectMalformedCreatesPatchesAndSplicesAtomically() throws {
    let registry = NativeRegistry()
    try BuiltinModules.install(in: registry)
    try registry.registerSwiftUI("test.panel@1", SlotPanel.self)
    let tree = Tree(registry: registry) { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    func name(_ s: String) -> [UInt8] { field(.nativeConfig, "{\"name\":\"\(s)\"}") }
    func group(_ id: UInt32, _ title: String, _ children: [UInt32] = []) -> [UInt8] {
        create(id, .native, [field(.nativeType, "foreign.slot@1"), name(title)], children)
    }
    func panel(_ children: [UInt32]) -> [UInt8] {
        create(1, .native, [field(.nativeType, "test.panel@1"), field(.nativeConfig, "{}")], children)
    }
    let attach = splice(0,0,0,[1])
    let title = group(2, "heading")
    let detail = group(3, "detail")
    for invalid in [
        packet(title, panel([2]), attach),
        packet(title, group(3, "heading"), panel([2,3]), attach),
        packet(title, group(3, "oops"), panel([2,3]), attach),
        packet(title, detail, panel([3,2]), attach),
        packet(title, create(3,.text), panel([2,3]), attach),
    ] {
        #expect(throws: WireError.self) { try apply(invalid, to: tree) }
        #expect(tree.elements.count == 1)
    }
    try apply(packet(title, detail, panel([2,3]), attach), to: tree)
    let element = try #require(tree.elements[1])
    let host = try #require(element.project().view as? SwiftUI.NSHostingView<NativeView>)
    let heading = try #require(tree.elements[2])
    #expect(host.fittingSize.width > 0)
    let label = create(4,.text,[text("Counter")])
    for invalid in [
        packet(label, splice(2,0,0,[4]), splice(1,0,2,[3,2])),
        packet(patch(2,[name("detail")])),
        packet(group(5, "bad"), splice(1,1,1,[5])),
        packet(splice(1,0,1,[])),
    ] {
        #expect(throws: WireError.self) { try apply(invalid, to: tree) }
        #expect(heading.children.isEmpty)
        #expect(element.children.map(\.id) == [2,3])
        #expect(tree.elements.count == 4)
        #expect(element.project().view === host)
    }
    try apply(packet(label, create(5,.text,[text("Unit")]), splice(2,0,0,[4,5])), to: tree)
    #expect(heading.children.count == 2)
    #expect(element.children.last?.id == 3)
    #expect(host.fittingSize.width > 0)
    try apply(packet(splice(2,0,2,[])), to: tree)
    #expect(heading.children.isEmpty)
    #expect(tree.elements[3]?.live == true)
}

@Test @MainActor func typedCommandsApplyOnceAfterValidationAndFollowTheMountedLifetime() throws {
    let registry = NativeRegistry()
    try registry.register("test.probe@1", ProbeControl.self)
    let tree = Tree(registry: registry) { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    func invoke(_ payload: String, _ id: UInt32 = 1) -> [UInt8] {
        [4] + le(id) + le(UInt32(payload.utf8.count)) + Array(payload.utf8)
    }
    let start = create(1, .native, [field(.nativeType,"test.probe@1"), field(.nativeConfig,#"{"amount":1}"#)])
    let attach = splice(0,0,0,[1])
    let advance = invoke(#"{"name":"increment","value":3}"#)
    let clear = invoke(#"{"name":"reset"}"#)
    let update = patch(1,[field(.nativeConfig,#"{"amount":2}"#)])
    #expect(throws: WireError.self) { try apply(packet(start, attach, advance), to: tree) }
    try apply(packet(start, attach), to: tree)
    let element = try #require(tree.elements[1])
    #expect(element.projection == nil)
    try apply(packet(advance, update, advance, clear, advance), to: tree)
    #expect(element.pendingCommands?.count == 4)
    let probe = try #require(element.project(appKitParent: false).control as? ProbeControl)
    #expect(element.pendingCommands == nil)
    #expect(probe.history == [5,8,0,3])
    for invalid in [
        invoke(#"{"name":"missing"}"#),
        invoke(#"{"name":"increment","value":"3"}"#),
        invoke(#"{"name":"increment","value":9007199254740992}"#),
        invoke(#"{"name":"reset","value":13}"#),
        invoke(#"{"name":"reset"}"#, 9),
        invoke(String(repeating: " ", count: 65537) + #"{"name":"reset"}"#),
        [4] + le(1) + le(10) + [0],
    ] {
        #expect(throws: (any Error).self) { try apply(packet(advance,update,invalid), to: tree) }
        #expect(probe.received == [2])
        #expect(probe.history == [5,8,0,3])
    }
    try apply(packet(update, advance, advance), to: tree)
    #expect(probe.history == [5,8,0,3,6,9])
    try apply(packet(update), to: tree)
    #expect(probe.history.count == 6)
    try apply(packet(advance,splice(0,0,1,[])), to: tree)
    #expect(probe.history.count == 6)
    #expect(probe.stops == 1)
    #expect(throws: WireError.self) { try apply(packet(advance), to: tree) }
}

@MainActor private var menuHits: [String] = []
@MainActor @Test func nativeMenuActionsTrackOneAcceptedRootAndPreserveSystemItems() throws {
    _ = NSApplication.shared
    menuHits.removeAll()
    let tree = Tree { id, event, first, _, ptr, length in
        guard let ptr else { return }
        MainActor.assumeIsolated {
            let text = String(decoding: Data(bytes: ptr, count: Int(length)), as: UTF8.self)
            menuHits.append("\(id)/\(event)/\(Int(first))/\(text)")
        }
    }
    var closed = 0
    let menus = ApplicationMenus(title: "Editor") { closed += 1 }
    let bar = menus.bar
    tree.menus = menus
    defer { tree.dispose() }
    let open = #"{"id":"open","title":"Open","key":"o","modifiers":0,"disabled":false,"checked":false}"#
    let check = #"{"id":"details","title":"Details","key":"d","modifiers":3,"disabled":true,"checked":true}"#
    func group(_ item: String, generation: Int = 1) -> [UInt8] {
        let spec = #"{"generation":\#(generation),"menus":[{"title":"File","items":[\#(item),null,{"title":"Panels","items":[\#(check)]}]},{"title":"View","items":[{"id":"zoom","title":"Zoom","disabled":false,"checked":false}]}]}"#
        return field(.menuBar, spec)
    }
    let oldEdit = try #require(bar.item(withTitle: "Edit")?.submenu)
    let editItems = oldEdit.items.filter { !$0.isSeparatorItem }
    #expect(editItems.allSatisfy { $0.target == nil })
    #expect(editItems.compactMap { $0.action.map(NSStringFromSelector) } ==
            ["undo:", "redo:", "cut:", "copy:", "paste:", "selectAll:"])
    let editor = NSTextView()
    #expect(editItems.suffix(4).allSatisfy { editor.responds(to: $0.action) })
    try apply(packet(create(1, .vstack, [group(open)]), splice(0, 0, 0, [1])), to: tree)
    #expect(bar.items.map(\.title) == ["Editor","File","Edit","View","Window"])
    let file = try #require(bar.item(withTitle: "File")?.submenu)
    let old = try #require(file.item(at: 0))
    #expect(old.keyEquivalent == "o" && old.keyEquivalentModifierMask == .command)
    #expect(file.item(at: 1)?.isSeparatorItem == true)
    let nested = try #require(file.item(at: 2)?.submenu?.item(at: 0))
    #expect(!nested.isEnabled && nested.state == .on)
    #expect(nested.keyEquivalentModifierMask == [.shift, .option, .command])
    let key = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command, timestamp: 0,
                                           windowNumber: 0, context: nil, characters: "o",
                                           charactersIgnoringModifiers: "o", isARepeat: false, keyCode: 31))
    #expect(bar.performKeyEquivalent(with: key))
    let prefix = "1/\(EventID.menuCommand.rawValue)/"
    #expect(menuHits == [prefix + "1/open"])
    _ = NSApp.sendAction(try #require(nested.action), to: nested.target, from: nested)
    #expect(menuHits.count == 1)
    // Faults after decoding a menu must leave both the item and callback live.
    let update = group(open.replacingOccurrences(of: "Open", with: "Reopen"), generation: 2)
    for invalid in [
        packet(patch(1, [update]), patch(888, [])),
        packet(patch(1, [group(open.replacingOccurrences(of: #""o""#, with: #""x""#))])),
        packet(patch(1, [group(check)])),
        packet(create(2, .vstack, [group(open)]), splice(1, 0, 0, [2])),
        packet(create(3, .text), splice(0, 0, 0, [3])),
    ] {
        #expect(throws: (any Error).self) { try apply(invalid, to: tree) }
        #expect(bar.item(withTitle: "File")?.submenu?.item(at: 0) === old)
    }
    try apply(packet(patch(1, [update])), to: tree)
    _ = NSApp.sendAction(try #require(old.action), to: old.target, from: old)
    #expect(menuHits.count == 1)
    let current = try #require(bar.item(withTitle: "File")?.submenu)
    #expect(current.item(at: 0)?.title == "Reopen")
    current.performActionForItem(at: 0)
    #expect(menuHits.last == prefix + "2/open")
    try apply(packet(splice(0, 0, 1, [])), to: tree)
    #expect(bar.items.map(\.title) == ["Editor","Edit","Window"])
    #expect(bar.item(withTitle: "Edit")?.submenu === oldEdit)
    current.performActionForItem(at: 0)
    #expect(menuHits.count == 2)
    bar.item(withTitle: "Window")?.submenu?.performActionForItem(at: 0)
    #expect(closed == 1)
}

private enum BoundControl: NativeSwiftComponent {
    struct Options: Decodable {
        let gain: Double
        let active: Bool
        let editSequences: [String: Int]?
    }
    static let acceptsChildren = false
    static func bindings(_ options: Options) -> [NativeBindingUpdate] {
        [NativeBindingUpdate("gain", options.gain, event: "onGain", revision: options.editSequences?["gain"]),
         NativeBindingUpdate("active", options.active, event: "onToggle", revision: options.editSequences?["active"])]
    }
    static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> some SwiftUI.View {
        Slider(value: context.binding("gain", fallback: options.gain))
    }
}

@Test @MainActor func nativeBindingRejectsStaleWritesAndReleasesItsElement() throws {
    let registry = NativeRegistry()
    try registry.registerSwiftUI("test.mix@1", BoundControl.self)
    let tree = Tree(registry: registry) { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    let first = field(.nativeConfig, #"{"gain":0,"active":false}"#)
    let before = field(.nativeConfig, #"{"gain":0.25,"active":true,"editSequences":{"gain":1,"active":1}}"#)
    let latest = field(.nativeConfig, #"{"gain":0.45,"active":true,"editSequences":{"gain":2,"active":1}}"#)
    let invalid = field(.nativeConfig, #"{"gain":0.6,"active":false,"editSequences":{"gain":3,"active":1}}"#)
    let start = field(.nativeType, "test.mix@1")
    #expect(throws: (any Error).self) {
        try apply(packet(create(1, .native, [start, before]), splice(0,0,0,[1])), to: tree)
    }
    try apply(packet(create(1, .native, [start, first]), splice(0,0,0,[1])), to: tree)
    let original = { [weak element = tree.elements[1]] in element }
    let context = NativeContext(try #require(original()))
    let gain = context.binding("gain", fallback: -1.0)
    let active = context.binding("active", fallback: true)
    #expect(gain.wrappedValue == 0)
    #expect(!active.wrappedValue)
    gain.wrappedValue = 0.25
    active.wrappedValue = true
    gain.wrappedValue = 0.56
    gain.wrappedValue = 0.56
    gain.wrappedValue = .nan
    #expect(gain.wrappedValue == 0.56)
    // An old acknowledgement updates its own field but cannot erase a
    // newer drag. A failed multi-operation transaction cannot affect either.
    try apply(packet(patch(1, [before])), to: tree)
    #expect(gain.wrappedValue == 0.56)
    #expect(active.wrappedValue)
    #expect(throws: (any Error).self) { try apply(packet(patch(1,[latest]), patch(999,[first])), to: tree) }
    #expect(gain.wrappedValue == 0.56)
    #expect(throws: (any Error).self) { try apply(packet(patch(1, [invalid])), to: tree) }
    #expect(active.wrappedValue)
    try apply(packet(patch(1,[latest])), to: tree)
    #expect(gain.wrappedValue == 0.45)
    let secondContext = NativeContext(try #require(original()))
    let another = secondContext.binding("gain", fallback: -1.0)
    another.wrappedValue = 0.85
    #expect(gain.wrappedValue == 0.85)
    try apply(packet(splice(0,0,1,[])), to: tree)
    #expect(!context.isMounted)
    #expect(original() == nil)
    another.wrappedValue = 0.1
    #expect(gain.wrappedValue == 0.85)
}

@Test @MainActor func nativeBindingValidatesValuesAndEmitsMonotonicRevisions() throws {
    let updates = [NativeBindingUpdate("level", 1, event: "onLevel", revision: nil),
                   NativeBindingUpdate("caption", "", event: "onCaption", revision: nil)]
    let batch = try NativeBindingBatch(updates, previous: nil)
    var messages: [(String, Int)] = []
    let context = NativeContext(mounted: { true }, bindings: batch) { messages.append(($0,$1)) }
    let level = context.binding("level", fallback: 0)
    let caption = context.binding("caption", fallback: "")
    level.wrappedValue = Int.max
    level.wrappedValue = 2
    level.wrappedValue = 2
    caption.wrappedValue = "🌱\0💡"
    level.wrappedValue = 0
    #expect(messages.map(\.1) == [1,1,2])
    #expect(messages[1].0.contains("onCaption"))
    #expect(caption.wrappedValue == "🌱\0💡")
    #expect(throws: NativeModuleError.invalidBinding) {
        _ = try NativeBindingBatch([NativeBindingUpdate("count", Int.max, event: "onCount", revision: nil)], previous: nil)
    }
}

@Test @MainActor func embeddedSurfacesOwnTheirEventsButNeverTheWindowMenu() throws {
    var log: [String] = []
    func surface(_ label: String) throws -> EmbeddedSurface {
        try EmbeddedSurface { id, kind, _, _, text in
            log.append("\(label) #\(id) \(kind) \(text)")
        }
    }
    let a = try surface("left"), b = try surface("right")
    #expect(a.version == schemaVersion)
    #expect(a.capabilities.contains("appkit.table@2"))
    let mount = Data(packet(create(1, .field, [text("original")]), splice(0,0,0,[1])))
    try a.apply(mount)
    try b.apply(mount)
    let left = try #require(a.tree.elements[1])
    let right = try #require(b.tree.elements[1])
    left.emit(.text, text: "café\0🎚")
    right.emit(.text, text: "two")
    #expect(log == ["left #1 3 café\0🎚", "right #1 3 two"])
    let change = Data(packet(patch(1,[text("after"), field(.menuBar, #"{"generation":1,"menus":[]}"#)])))
    #expect(throws: WireError.self) { try a.apply(change) }
    #expect(left.props.text == "original")
    #expect(a.isMounted && b.isMounted)
    a.dispose()
    a.dispose()
    #expect(!a.isMounted && b.isMounted)
    #expect(throws: WireError.self) { try a.apply(mount) }
    left.emit(.text, text: "late")
    right.emit(.text, text: "three")
    #expect(log.count == 3 && log.last == "right #1 3 three")
    b.dispose()
}

@Test @MainActor func nativeAccessibilityDoesNotHidePixelsOrMoveFocus() throws {
    _ = NSApplication.shared
    let tree = Tree(registry: try NativeRegistry.installed()) { _,_,_,_,_,_ in }
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 300, height: 120),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    let content = WindowContent()
    window.contentView = content
    tree.content = content
    defer { tree.dispose(); window.close() }

    let label = create(1, .native, [
        field(.nativeType, "appkit.label@1"),
        field(.nativeConfig, #"{"text":"Repeated label"}"#), [FieldID.accessibilityHidden.rawValue,1],
    ])
    let search = create(2, .native, [
        field(.nativeType, "appkit.search@2"),
        field(.nativeConfig, #"{"value":"","editSequence":0}"#),
        field(.accessible, "Search messages"),
    ])
    let stack = create(3, .native, [
        field(.nativeType, "appkit.stack@1"),
        field(.nativeConfig, #"{"vertical":true,"accessibilityGroup":true}"#),
        field(.accessible, "Messages"),
    ], [1,2])
    try apply(packet(label, search, stack, splice(0,0,0,[3])), to: tree)
    content.layoutSubtreeIfNeeded()
    let text = try #require(tree.elements[1]?.projection?.view as? NSTextField)
    let input = try #require(tree.elements[2]?.projection?.view as? NSSearchField)
    let group = try #require(tree.elements[3]?.projection?.view as? NSStackView)
    #expect(group.isAccessibilityElement())
    #expect(group.accessibilityRole() == .group && group.accessibilityLabel() == "Messages")
    #expect(!text.isHidden && text.isAccessibilityHidden())
    #expect(input.accessibilityLabel() == "Search messages" && !input.isAccessibilityHidden())
    #expect(window.makeFirstResponder(input))
    let responder = window.firstResponder
    try apply(packet(patch(1, [[FieldID.accessibilityHidden.rawValue | 128]]),
                     patch(3, [field(.accessible, "All messages")])), to: tree)
    #expect(!text.isHidden && !text.isAccessibilityHidden())
    #expect(group.accessibilityLabel() == "All messages")
    #expect(responder === window.firstResponder && input === tree.elements[2]?.projection?.view)
}
