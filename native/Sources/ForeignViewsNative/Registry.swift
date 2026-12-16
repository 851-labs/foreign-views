import AppKit
import SwiftUI

/// Native modules emit small typed events through the window's existing queue.
/// The context is not a pointer to Bun and never keeps a removed element alive.
@MainActor public final class NativeContext {
    private weak var element: Element?
    init(_ element: Element) { self.element = element }
    public var isMounted: Bool { element?.live == true }

    private struct Event<T: Encodable>: Encodable {
        let name: String
        let value: T
    }

    public func emit(_ name: String) { emit(name, Optional<Int>.none) }
    public func emit<T: Encodable>(_ name: String, _ value: T, revision: Int = 0) {
        guard let element, element.live, let data = try? JSONEncoder().encode(Event(name: name, value: value)) else { return }
        element.emit(.native, 0, Double(revision), text: String(decoding: data, as: UTF8.self))
    }
}

@MainActor public protocol NativeObject: AnyObject {
    var view: NSView { get }
    func setChildren(_ children: [NSView])
    func dismantle()
}

public extension NativeObject {
    func setChildren(_ children: [NSView]) {}
    func dismantle() {}
}

/// prepare is a pure function. An entire commit may still be rejected after it
/// runs. Only init, update and setChildren are allowed to touch the view.
@MainActor public protocol NativeComponent: NativeObject {
    associatedtype Options: Decodable
    associatedtype State = Options
    static var acceptsChildren: Bool { get }
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State
    init(context: NativeContext)
    func update(_ state: State)
}

public extension NativeComponent {
    static var acceptsChildren: Bool { false }
}
public extension NativeComponent where State == Options {
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard data == nil else { throw WireError.invalid("unexpected binary payload") }
        return options
    }
}

// The type is erased only here. Both closures come from the same registration.
// The packet reader forbids replacing the factory of an existing handle.
@MainActor struct NativeRecipe {
    let state: Any
    let create: (NativeContext) -> any NativeObject
    let update: (any NativeObject) -> Void
    let acceptsChildren: Bool
}

@MainActor public final class NativeRegistry {
    public init() {}
    private typealias Prepare = (Data, Data?, Any?) throws -> NativeRecipe
    private var factories: [String: Prepare] = [:]

    public func register<C: NativeComponent>(_ name: String, _ type: C.Type) throws {
        guard name.wholeMatch(of: /[a-zA-Z][A-Za-z0-9_.-]{0,119}@[1-9][0-9]{0,5}/) != nil,
              factories[name] == nil else { throw WireError.invalid("invalid or duplicate native type " + name) }
        factories[name] = { config, data, previous in
            let options = try JSONDecoder().decode(C.Options.self, from: config)
            let state = try C.prepare(options, data: data, previous: previous as? C.State)
            return NativeRecipe(state: state, create: { C(context: $0) },
                                update: { ($0 as! C).update(state) }, acceptsChildren: C.acceptsChildren)
        }
    }

    func prepare(_ p: Props, previous: NativeRecipe?) throws -> NativeRecipe {
        guard let name = p.nativeType, let make = factories[name] else {
            throw WireError.invalid("unregistered native component " + (p.nativeType ?? "(missing)"))
        }
        guard let config = p.nativeConfig, config.utf8.count <= 4 * 1024 * 1024 else {
            throw WireError.invalid("missing or oversized native configuration")
        }
        return try make(Data(config.utf8), p.nativeData, previous?.state)
    }
}
