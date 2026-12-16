import Foundation
@testable import ForeignViewsNative

func le(_ value: UInt32) -> [UInt8] { withUnsafeBytes(of: value.littleEndian, Array.init) }
func number(_ x: Double) -> [UInt8] { withUnsafeBytes(of: x.bitPattern.littleEndian, Array.init) }

func text(_ s: String) -> [UInt8] {
    [FieldID.text.rawValue] + le(UInt32(s.utf8.count)) + Array(s.utf8)
}
func ids(_ values: [UInt32]) -> [UInt8] {
    le(UInt32(values.count)) + values.flatMap(le)
}
func fields(_ list: [[UInt8]]) -> [UInt8] { [UInt8(list.count)] + list.flatMap { $0 } }
func create(_ id: UInt32, _ kind: Kind, _ properties: [[UInt8]] = [], _ children: [UInt32] = []) -> [UInt8] {
    var op = [UInt8(1)] + le(id) + [kind.rawValue]
    op += fields(properties)
    return op + ids(children)
}
func patch(_ id: UInt32, _ properties: [[UInt8]]) -> [UInt8] {
    [2] + le(id) + fields(properties)
}
func splice(_ parent: UInt32, _ first: UInt32, _ remove: UInt32, _ children: [UInt32]) -> [UInt8] {
    var op = [UInt8(3)] + le(parent)
    op += le(first) + le(remove)
    return op + ids(children)
}
func packet(_ ops: [UInt8]...) -> [UInt8] {
    le(schemaVersion) + le(UInt32(ops.count)) + ops.flatMap { $0 }
}
@MainActor func apply(_ input: [UInt8], to tree: Tree) throws {
    try input.withUnsafeBytes { try tree.apply($0) }
}
func field(_ key: FieldID, _ value: String) -> [UInt8] {
    [key.rawValue] + le(UInt32(value.utf8.count)) + Array(value.utf8)
}
