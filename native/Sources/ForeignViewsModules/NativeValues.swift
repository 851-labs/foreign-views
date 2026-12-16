import SwiftUI

/// A projection for one required scalar. Validation must be deterministic
/// and free of side effects. It may run for a packet that never commits.
/// Conversion to a platform value only happens on the main actor.
public protocol NativeValueAdapter {
    associatedtype Wire: NativeFieldValue & Codable & Equatable & Sendable
    associatedtype Value
    static func accepts(_ value: Wire) -> Bool
    @MainActor static func decode(_ value: Wire) -> Value
    @MainActor static func encode(_ value: Value) -> Wire?
}

public extension NativeValueAdapter {
    static func accepts(_ value: Wire) -> Bool { true }
}

/// These generic calls require a real Swift conformance. A module supplies
/// a type, never an expression string or a pointer to a live object.
public enum NativeValues {
    public static func validate<A: NativeValueAdapter>(_ adapter: A.Type, _ value: A.Wire) throws {
        guard A.accepts(value) else { throw NativeModuleError.invalidValue }
    }

    @MainActor public static func value<A: NativeValueAdapter>(_ adapter: A.Type, _ value: A.Wire) -> A.Value {
        A.decode(value)
    }

    @MainActor static func encoded<A: NativeValueAdapter>(_ adapter: A.Type, _ value: A.Value) -> A.Wire? {
        guard let wire = A.encode(value), (try? checkNativeValue(wire)) != nil, A.accepts(wire) else { return nil }
        return wire
    }

    @MainActor public static func binding<A: NativeValueAdapter>(
        _ adapter: A.Type, _ input: Binding<A.Wire>
    ) -> Binding<A.Value> {
        Binding(get: { A.decode(input.wrappedValue) }, set: { value, transaction in
            guard let wire = encoded(adapter, value) else { return }
            input.transaction(transaction).wrappedValue = wire
        })
    }

    /// AppKit target-action runs after a property changes. An invalid or
    /// quantized edit is corrected from the same cell, without an extra event.
    @MainActor public static func edit<A: NativeValueAdapter>(
        _ adapter: A.Type, _ value: A.Value, in context: NativeContext, field: String
    ) -> A.Value? {
        guard context.isMounted else { return nil }
        if let wire = encoded(adapter, value) { context.setBoundValue(field, wire) }
        guard let current = context.currentValue(field, as: A.Wire.self) else { return nil }
        return A.decode(current)
    }
}
