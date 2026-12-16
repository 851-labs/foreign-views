import AppKit
import SwiftUI

/// Native modules emit small typed events through the window's existing queue.
/// The context is not a pointer to Bun and never keeps a removed element alive.
@MainActor public final class NativeContext {
    private let mounted: () -> Bool
    private let enqueue: (String, Int) -> Void

    package init(mounted: @escaping () -> Bool, enqueue: @escaping (String, Int) -> Void) {
        self.mounted = mounted
        self.enqueue = enqueue
    }
    public var isMounted: Bool { mounted() }

    private struct Event<T: Encodable>: Encodable {
        let name: String
        let value: T
    }

    public func emit(_ name: String) { emit(name, Optional<Int>.none) }
    public func emit<T: Encodable>(_ name: String, _ value: T, revision: Int = 0) {
        guard isMounted, let data = try? JSONEncoder().encode(Event(name: name, value: value)) else { return }
        enqueue(String(decoding: data, as: UTF8.self), revision)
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
        guard data == nil else { throw NativeModuleError.unexpectedData }
        return options
    }
}

public enum NativeModuleError: Error { case unexpectedData }

/// Children are rendered in their parent SwiftUI environment. A native modifier
/// can wrap this view directly, without a new hosting view for every child.
@MainActor public struct NativeChildren: View {
    public struct Item: Identifiable {
        public let id: UInt32
        public let content: AnyView
        package init(id: UInt32, content: AnyView) { self.id = id; self.content = content }
    }
    public let items: [Item]
    package init(items: [Item]) { self.items = items }
    /// Generated factories address each slot in the order declared by the module.
    public func content(at index: Int) -> AnyView {
        guard items.indices.contains(index) else { return AnyView(EmptyView()) }
        return items[index].content
    }
    public var body: some View {
        ForEach(items) { $0.content }
    }
}

@MainActor public protocol NativeSwiftComponent {
    associatedtype Options: Decodable & Sendable
    associatedtype Body: View
    static var acceptsChildren: Bool { get }
    static var slotNames: [String] { get }
    @ViewBuilder static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> Body
}

public extension NativeSwiftComponent {
    static var slotNames: [String] { [] }
}

/// Generated Swift modules see this small interface. The registry itself,
/// element tree, transactions and native scheduler are private to the host.
@MainActor public protocol NativeRegistrar {
    func register<C: NativeComponent>(_ name: String, _ type: C.Type, contract: String?, acceptsChildren: Bool?) throws
    func registerSwiftUI<C: NativeSwiftComponent>(_ name: String, _ type: C.Type, contract: String?) throws
}
