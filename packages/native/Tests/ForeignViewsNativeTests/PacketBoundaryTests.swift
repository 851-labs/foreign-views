import Foundation
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

@MainActor
private func rejects(_ message: String, _ operation: () throws -> Void) throws {
    do {
        try operation()
        Issue.record("Accepted invalid input, expected \(message)")
    } catch WireError.invalid(let reason) {
        #expect(reason == message)
    }
}

private func integer(_ field: FieldID, _ value: Int32) -> [UInt8] {
    [field.rawValue] + le(UInt32(bitPattern: value))
}

private func floats(_ field: FieldID, _ values: [Float]) -> [UInt8] {
    [field.rawValue] + ids(values.map(\.bitPattern))
}

@Test @MainActor func packetBoundaryDecodesGeometryColorsAndGlass() throws {
    let tree = Tree { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    let colors: [UInt32] = [0x010203, 0xff0000, 0x8800ff, 0xffffff]
    // A static wave has a base value and three zero animation parameters.
    let coordinates: [Float] = [0, 0, 1, 0, 0, 1, 1, 1]
    let points = coordinates.flatMap { value -> [Float] in [value, 0, 0, 0] }
    let mesh = create(1, .mesh, [integer(.columns, 2), [FieldID.colors.rawValue] + ids(colors),
                                 floats(.coordinates, points), [FieldID.glass.rawValue] + number(-1)])
    let list = create(2, .list, [integer(.itemCount, 0), integer(.first, 0), [FieldID.rowHeight.rawValue] + number(1)])
    let metal = create(3, .metal, [integer(.orbitOffset, 14), floats(.uniforms, Array(repeating: 1, count: 16)),
                                   floats(.particles, [0, 1, 0.25, 1])])
    try apply(packet(mesh, list, metal, splice(0, 0, 0, [1, 2, 3])), to: tree)
    let node = try #require(tree.elements[1])
    #expect(node.props.glass == .capsule)
    #expect(node.props.colors == colors.map(Int.init))
    #expect(node.props.coordinates == points)
    #expect(tree.elements[2]?.props.itemCount == 0)
    #expect(tree.elements[3]?.props.orbitOffset == 14)
    try apply(packet(patch(2, [[FieldID.first.rawValue | 128]]),
                     patch(3, [[FieldID.particles.rawValue | 128]])), to: tree)
    #expect(tree.elements[2]?.props.first == nil)
    #expect(tree.elements[3]?.props.particles == nil)
    try apply(packet(patch(1, [[FieldID.glass.rawValue] + number(3.5)])), to: tree)
    #expect(node.props.glass == .rect(3.5))
    try rejects("truncated colors") {
        try apply(packet(patch(1, [[FieldID.colors.rawValue] + le(2) + le(0x223344)])), to: tree)
    }
    #expect(node.props.colors == colors.map(Int.init))
}

@Test @MainActor func packetBoundaryFailuresLeaveMountedTreeUnchanged() throws {
    let tree = Tree { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    try apply(packet(create(1, .text, [text("unchanged")]), splice(0, 0, 0, [1])), to: tree)
    let original = try #require(tree.elements[1])
    let update = patch(1, [text("staged")])
    let unavailable = packet(update, create(2, .slider), splice(0, 1, 0, [2]))
    try rejects("view slider unavailable, rebuild with --all-native") {
        try unavailable.withUnsafeBytes { try tree.apply($0, supports: { $0 != .slider }) }
    }
    let cases: [(String, [UInt8])] = [
        ("duplicate or missing new child", packet(update, create(2, .text), create(3, .text), create(4, .vstack, [], [2, 2]))),
        ("unknown or repeated splice", packet(update, splice(0, 0, 1, []), splice(0, 0, 0, []))),
        ("module data on a non-module", packet(update, create(2, .text, [field(.nativeConfig, "{}")]))),
        ("invalid module layout", packet(update, create(2, .native, [[FieldID.height.rawValue] + number(-1)]))),
        ("invalid module layout", packet(update, create(2, .native, [[FieldID.opacity.rawValue] + number(1.01)]))),
        ("slider range", packet(update, create(2, .slider, [[FieldID.min.rawValue] + number(1)]))),
        ("invalid list extent", packet(update, create(2, .list))),
        ("invalid list extent", packet(update, create(2, .list, [integer(.itemCount, 2)]))),
        ("invalid list extent", packet(update, create(2, .list, [integer(.itemCount, 2), integer(.first, -1),
                                                              [FieldID.rowHeight.rawValue] + number(10)]))),
        ("invalid orbit uniform pair", packet(update, create(2, .metal, [integer(.orbitOffset, 15)]))),
        ("invalid orbit uniform pair", packet(update, create(2, .metal, [integer(.orbitOffset, 0)]))),
        ("invalid orbit uniform pair", packet(update, create(2, .metal, [integer(.orbitOffset, 0), floats(.uniforms, [1])]))),
        ("invalid point buffer", packet(update, create(2, .metal, [floats(.particles, [1, 2, 3])]))),
    ]
    for (reason, bytes) in cases {
        try rejects(reason) { try apply(bytes, to: tree) }
        #expect(tree.root.children.first === original)
        #expect(tree.elements.count == 2)
        #expect(original.live && original.props.text == "unchanged")
    }
    try apply(unavailable, to: tree)
    #expect(tree.elements[2]?.kind == .slider)
    #expect(original.props.text == "staged")
}

@Test @MainActor func packetBoundaryRejectsAnOversizedServiceEnvelopeBeforeDecoding() throws {
    let tree = Tree { _,_,_,_,_,_ in }
    defer { tree.dispose() }
    // The longest service name, a stamp, the three lengths and an oversized payload.
    let name = String(repeating: "a", count: 120) + "@123456"
    let stamp = String(repeating: "0", count: 32)
    var request = [UInt8(5)] + le(1) + le(127) + Array(name.utf8)
    request += le(32) + Array(stamp.utf8)
    let size = NativeServiceOperation.limit + 1
    request += le(UInt32(size)) + Array(repeating: 0, count: size)
    try rejects("oversized service request") { try apply(packet(request), to: tree) }
    #expect(tree.services.count == 0)
}

@Test @MainActor func registryBoundaryEnforcesUTF8LimitAndReportsMissingFactories() throws {
    let registry = NativeRegistry()
    try rejects("unregistered native component (missing)") {
        _ = try registry.prepare(Props(), previous: nil)
    }
    try rejects("unregistered native component appkit.stack@1, rebuild with --all-native") {
        _ = try registry.prepare(Props(nativeType: "appkit.stack@1"), previous: nil)
    }
    try registry.registerSwiftUI("foreign.slot@1", SlotGroup.self)
    var props = Props(nativeType: "foreign.slot@1")
    try rejects("missing or oversized native configuration") { _ = try registry.prepare(props, previous: nil) }
    let limit = 4 * 1024 * 1024
    let json = #"{"name":"résumé"}"#
    props.nativeConfig = json + String(repeating: " ", count: limit - json.utf8.count)
    let recipe = try registry.prepare(props, previous: nil)
    #expect((recipe.state as? SlotGroup.Options)?.name == "résumé")
    props.nativeConfig?.append(" ")
    try rejects("missing or oversized native configuration") { _ = try registry.prepare(props, previous: recipe) }
    #expect((recipe.state as? SlotGroup.Options)?.name == "résumé")
}
