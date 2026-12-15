import SwiftUI

public typealias EventSink = @convention(c) (UnsafePointer<CChar>) -> Void

struct WindowSpec: Decodable {
    let title: String
    let width, height: CGFloat
    let appearance: String?
    let root: Node
}
enum Kind: String, Decodable {
    case vstack, hstack, zstack, spacer, text, symbol, button, field, toggle, slider, mesh, web
}
struct Node: Decodable, Identifiable {
    let id: String
    let kind: Kind
    let props: Props
    let children: [Node]
}
enum GlassShape: Decodable, Equatable {
    case capsule, rect(CGFloat)
    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if (try? value.decode(String.self)) == "capsule" { self = .capsule }
        else { self = .rect(try value.decode(CGFloat.self)) }
    }
}
struct Coordinate: Decodable, Equatable {
    let base: Float
    let amplitude, frequency, phase: Float?
    func at(_ t: Float) -> Float {
        base + (amplitude ?? 0) * sin(t * (frequency ?? 0) + (phase ?? 0))
    }
}
struct Props: Decodable, Equatable {
    let width, height, spacing, insetX, top, bottom, size: CGFloat?
    let fill, secondary, rounded, digits, singleLine, numeric, transition: Bool?
    let weight, align, label, icon, html: String?
    let glass: GlassShape?
    let opacity, fade, min, max: Double?
    let large, prominent: Bool?
    let bounce, columns: Int?
    let coordinates: [Coordinate]?
    let colors: [Int]?
    var text: String?
    var checked: Bool?
    var value: Double?
}

// Preserve SwiftUI identity and native editing state across tree updates.
// Only changed props or a changed list of children invalidate a view.
@MainActor @Observable
final class Element: Identifiable {
    nonisolated let id: String
    let kind: Kind
    var props: Props
    var children: [Element]
    let sink: EventSink

    init(_ node: Node, sink: @escaping EventSink) {
        id = node.id
        kind = node.kind
        props = node.props
        self.sink = sink
        children = node.children.map { Element($0, sink: sink) }
    }

    func reconcile(_ node: Node) {
        if props != node.props { props = node.props }
        var changed = children.count != node.children.count
        let next = node.children.enumerated().map { index, child -> Element in
            if children.indices.contains(index) {
                let current = children[index]
                if current.id == child.id && current.kind == child.kind {
                    current.reconcile(child)
                    return current
                }
            }
            changed = true
            return Element(child, sink: sink)
        }
        if changed { children = next }
    }

    func emit(_ event: String, _ value: Any = NSNull()) {
        let payload: [String: Any] = ["id": id, "event": event, "value": value]
        guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
        String(decoding: data, as: UTF8.self).withCString { sink($0) }
    }

    // Apply native input immediately, then let TypeScript reconcile the result.
    func binding<T>(_ key: WritableKeyPath<Props, T?>, fallback: T) -> Binding<T> {
        Binding(get: { self.props[keyPath: key] ?? fallback }, set: { value in
            self.props[keyPath: key] = value
            self.emit("change", value)
        })
    }
}
