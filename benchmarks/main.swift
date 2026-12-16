import Foundation
@testable import ForeignViewsNative

// Decodable types from the former whole-tree JSON path (commit 33efdcc).
// Measure only decoding for that path. It would also have to reconcile.
private struct OldNode: Decodable {
    let id: String
    let kind: OldKind
    let props: OldProps
    let children: [OldNode]
}
private enum OldKind: String, Decodable {
    case vstack, hstack, zstack, spacer, text, symbol, button, field, toggle, slider, mesh, web
}
private struct OldShape: Decodable {
    init(from decoder: Decoder) throws {
        let v = try decoder.singleValueContainer()
        if (try? v.decode(String.self)) != "capsule" { _ = try v.decode(CGFloat.self) }
    }
}
private struct OldCoordinate: Decodable {
    let base: Float
    let amplitude, frequency, phase: Float?
}
private struct OldProps: Decodable {
    let width, height, spacing, insetX, top, bottom, size: CGFloat?
    let fill, secondary, rounded, digits, singleLine, numeric, transition: Bool?
    let weight, align, label, icon, html: String?
    let glass: OldShape?
    let opacity, fade, min, max: Double?
    let large, prominent: Bool?
    let bounce, columns: Int?
    let coordinates: [OldCoordinate]?
    let colors: [Int]?
    let text: String?
    let checked: Bool?
    let value: Double?
}

func now() -> UInt64 { DispatchTime.now().uptimeNanoseconds }
func millis(_ start: UInt64) -> Double { Double(now() - start) / 1_000_000 }
func median(_ values: [Double]) -> Double { values.sorted()[values.count/2] }

var measurements: [[String:Double]] = []
for arg in CommandLine.arguments.dropFirst() {
    let n = Int(arg)!
    func read(_ ext: String) throws -> Data {
        try Data(contentsOf: URL(fileURLWithPath: ".build/bench/" + arg + "." + ext))
    }
    let json = try read("json"), create = try read("bin")
    let patches = [try read("a"), try read("b")]
    let tree = Tree { _,_,_,_,_,_ in }
    var legacy: [Double] = [], binary: [Double] = []
    for i in 0..<12 {
        let t = now()
        let result = try JSONDecoder().decode(OldNode.self, from: json)
        let ms = millis(t)
        precondition(result.children.count == n && result.children.last?.children.count == 3)
        if i > 0 { legacy.append(ms) }
    }
    let t = now()
    try create.withUnsafeBytes { try tree.apply($0) }
    let mount = millis(t)
    precondition(tree.elements.count == 4*n+2)
    let target = tree.root.children[0].children.last!.children[1]
    for i in 0..<1101 {
        let bytes = patches[i%2]
        let start = now()
        try bytes.withUnsafeBytes { try tree.apply($0) }
        let ms = millis(start)
        precondition(target.props.text == (i%2 == 0 ? "95.7" : "95.6"))
        if i >= 100 { binary.append(ms) }
    }
    measurements.append(["rows":Double(n), "jsonDecodeMs":median(legacy),
        "mountApplyMs":mount, "patchApplyMs":median(binary)])
}
print(String(decoding: try JSONEncoder().encode(measurements), as: UTF8.self))
