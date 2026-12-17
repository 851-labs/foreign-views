import SwiftUI

/// The factory describes a worker snapshot during preflight. The actual
/// Binding values belong to a mounted element and survive repeated body calls.
@MainActor public struct NativeBindingUpdate {
    fileprivate let name: String
    fileprivate let value: Any
    fileprivate let event: String
    fileprivate let revision: Int
    fileprivate let unchanged: (Any) -> Bool

    public init<Value: Equatable & Encodable & Sendable>(
        _ name: String, _ value: Value, event: String, revision: Int?
    ) {
        self.name = name
        self.value = value
        self.event = event
        self.revision = revision ?? 0
        self.unchanged = { ($0 as? Value) == value }
    }
}

private let maxSafe = 9_007_199_254_740_991

private func supported(_ value: Any) -> Bool {
    switch value {
    case let number as Int: return (-maxSafe...maxSafe).contains(number)
    case let number as Double: return number.isFinite
    case is Bool, is String: return true
    default: return false
    }
}

@MainActor @Observable private final class Cell {
    var value: Any
    let event: String
    @ObservationIgnored var revision = 0

    init(_ update: NativeBindingUpdate) {
        value = update.value
        event = update.event
    }

    func write<Value: Equatable & Encodable & Sendable>(_ next: Value, into context: NativeContext) {
        guard context.isMounted, revision < maxSafe, supported(next),
              let last = value as? Value, next != last else { return }
        // An event can exceed the transport limit after escaping. Do not
        // advance the revision unless the worker can actually acknowledge it.
        context.emitIfAccepted(event, next, revision: revision + 1) {
            revision += 1
            value = next
        }
    }
}

@MainActor package struct NativeBindingBatch {
    private let cells: [String: Cell]
    private let updates: [NativeBindingUpdate]

    package static func prepare(_ updates: [NativeBindingUpdate], previous: Self?) throws -> Self? {
        if updates.isEmpty && previous == nil { return nil }
        return try Self(updates, previous: previous)
    }

    package init(_ updates: [NativeBindingUpdate], previous: Self?) throws {
        var cells: [String: Cell] = [:]
        var events = Set<String>()
        guard updates.count <= 64, previous == nil || previous?.cells.count == updates.count else {
            throw NativeModuleError.invalidBinding
        }
        for update in updates {
            let cell = previous?.cells[update.name] ?? Cell(update)
            guard cells[update.name] == nil, events.insert(update.event).inserted,
                  previous == nil || previous?.cells[update.name] != nil,
                  cell.event == update.event, type(of: cell.value) == type(of: update.value),
                  supported(update.value), (0...cell.revision).contains(update.revision)
            else { throw NativeModuleError.invalidBinding }
            cells[update.name] = cell
        }
        self.cells = cells
        self.updates = updates
    }

    /// No shared cell is changed unless the entire transaction is accepted.
    /// One pending slider edit must not suppress a correction to a sibling.
    package func commit() {
        for update in updates {
            guard let cell = cells[update.name], cell.revision == update.revision,
                  !update.unchanged(cell.value) else { continue }
            cell.value = update.value
        }
    }

    fileprivate func cell(_ name: String) -> Cell? { cells[name] }
}

public extension NativeContext {
    internal func currentValue<Value>(_ name: String, as: Value.Type) -> Value? {
        bindings?.cell(name)?.value as? Value
    }

    /// Read the latest accepted value for a native control. A pending
    /// AppKit edit wins over a worker reply to an earlier event.
    func boundValue<Value: Equatable & Encodable & Sendable>(_ name: String, fallback: Value) -> Value {
        currentValue(name, as: Value.self) ?? fallback
    }

    func setBoundValue<Value: Equatable & Encodable & Sendable>(_ name: String, _ next: Value) {
        bindings?.cell(name)?.write(next, into: self)
    }

    /// Generated factories always use the matching Swift type and field name.
    func binding<Value: Equatable & Encodable & Sendable>(_ name: String, fallback: Value) -> Binding<Value> {
        guard let cell = bindings?.cell(name), cell.value is Value else { return .constant(fallback) }
        return Binding(get: { cell.value as? Value ?? fallback }, set: { cell.write($0, into: self) })
    }
}
