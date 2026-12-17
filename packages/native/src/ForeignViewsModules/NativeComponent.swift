import AppKit
import SwiftUI

/// Native modules emit small typed events through the window's existing queue.
/// The context is not a pointer to Bun and never keeps a removed element alive.
@MainActor public final class NativeContext {
    private let mounted: () -> Bool
    private let enqueue: (String, Int) -> Void

    package let bindings: NativeBindingBatch?

    package init(mounted: @escaping () -> Bool, bindings: NativeBindingBatch? = nil, enqueue: @escaping (String, Int) -> Void) {
        self.bindings = bindings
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
        emitIfAccepted(name, value, revision: revision) {}
    }

    func emitIfAccepted<T: Encodable>(_ name: String, _ value: T, revision: Int, commit: () -> Void) {
        guard isMounted, (try? checkNativeValue(value)) != nil,
              let data = try? JSONEncoder().encode(Event(name: name, value: value)),
              data.count <= 4 * 1024 * 1024 else { return }
        commit()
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
    associatedtype Command: Decodable & Sendable = NoNativeCommand
    static var acceptsChildren: Bool { get }
    /// A control may declare immediate, main-actor values that accept
    /// delayed worker acknowledgements through the same cells as SwiftUI.
    static func bindings(_ options: Options) -> [NativeBindingUpdate]
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State
    init(context: NativeContext)
    func update(_ state: State)
    /// Only components with a handler accept commands from script.
    static var commandHandler: (@MainActor (Self, Command) -> Void)? { get }
}

/// Adopt alongside NativeComponent or NativeControllerComponent for handwritten
/// controls with commands. Generated modules add this conformance automatically.
@MainActor public protocol NativeCommandComponent: AnyObject {
    associatedtype Command: Decodable & Sendable
    /// Apply each validated operation once, after the batch's state changes.
    func perform(_ command: Command)
}

public extension NativeCommandComponent {
    static var commandHandler: (@MainActor (Self, Command) -> Void)? {
        { component, command in component.perform(command) }
    }
}

/// A leaf that owns one stable controller. The host manages containment and
/// outer layout. Children internal to this controller remain app-owned.
@MainActor public protocol NativeControllerComponent: NativeComponent {
    var controller: NSViewController { get }
}

public extension NativeControllerComponent {
    var view: NSView { controller.view }
}

public enum NoNativeCommand: Decodable, Sendable {
    public init(from decoder: Decoder) throws { throw NativeModuleError.invalidCommand }
}
public extension NativeComponent where Command == NoNativeCommand {
    static var commandHandler: (@MainActor (Self, NoNativeCommand) -> Void)? { nil }
}

public extension NativeComponent {
    static var acceptsChildren: Bool { false }
    static func bindings(_ options: Options) -> [NativeBindingUpdate] { [] }
}
public extension NativeComponent where State == Options {
    static func prepare(_ options: Options, data: Data?, previous: State?) throws -> State {
        guard data == nil else { throw NativeModuleError.unexpectedData }
        return options
    }
}

public enum NativeModuleError: Error { case unexpectedData, invalidCommand, invalidBinding, invalidValue }

/// The generated command enum decodes a single, bounded request. Only the
/// declared argument type is accepted. Raw selectors never reach AppKit.
public struct NativeCall {
    private enum Key: String, CodingKey { case name, value }
    private let arguments: KeyedDecodingContainer<Key>
    public let name: String
    public init(_ decoder: any Decoder) throws {
        arguments = try decoder.container(keyedBy: Key.self)
        name = try arguments.decode(String.self, forKey: .name)
    }
    public func noValue() throws {
        guard !arguments.contains(.value) else { throw NativeModuleError.invalidCommand }
    }
    public func value<T: Decodable>(_ type: T.Type) throws -> T {
        let value = try arguments.decode(type, forKey: .value)
        do { try checkNativeValue(value) }
        catch { throw NativeModuleError.invalidCommand }
        return value
    }
}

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
    static func bindings(_ options: Options) -> [NativeBindingUpdate]
    @ViewBuilder static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> Body
}

public extension NativeSwiftComponent {
    static var slotNames: [String] { [] }
    static func bindings(_ options: Options) -> [NativeBindingUpdate] { [] }
}

/// Generated Swift modules see this small interface. The registry itself,
/// element tree, transactions and native scheduler are private to the host.
@MainActor public protocol NativeRegistrar {
    func register<C: NativeComponent>(_ name: String, _ type: C.Type, contract: String?, acceptsChildren: Bool?) throws
    func registerService<S: NativeService>(_ name: String, _ type: S.Type, contract: String) throws
    func registerController<C: NativeControllerComponent>(_ name: String, _ type: C.Type, contract: String?) throws
    func registerSwiftUI<C: NativeSwiftComponent>(_ name: String, _ type: C.Type, contract: String?) throws
}
