/// The generated decoder and TypeScript encoder charge records, array
/// containers, elements and present fields against the same budget.
public struct NativeBudget {
    private var remaining = 65_536
    fileprivate var bytes = 4 * 1024 * 1024

    public init() {}

    public mutating func take() throws {
        guard remaining > 0 else { throw NativeModuleError.invalidValue }
        remaining -= 1
    }
}

public protocol NativeFieldValue {
    func validateNative(_ budget: inout NativeBudget) throws
}

package func checkNativeValue(_ value: Any) throws {
    if let typed = value as? any NativeFieldValue {
        var budget = NativeBudget()
        try typed.validateNative(&budget)
    }
}

extension Bool: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws { try budget.take() }
}

extension String: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws {
        try budget.take()
        budget.bytes -= utf8.count
        guard budget.bytes >= 0 else { throw NativeModuleError.invalidValue }
    }
}

extension Double: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws {
        guard isFinite else { throw NativeModuleError.invalidValue }
        try budget.take()
    }
}

extension Int: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws {
        guard (-9_007_199_254_740_991...9_007_199_254_740_991).contains(self)
        else { throw NativeModuleError.invalidValue }
        try budget.take()
    }
}

extension Optional: NativeFieldValue where Wrapped: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws {
        try self?.validateNative(&budget)
    }
}

extension Array: NativeFieldValue where Element: NativeFieldValue {
    public func validateNative(_ budget: inout NativeBudget) throws {
        guard count <= 4096 else { throw NativeModuleError.invalidValue }
        try budget.take()
        for item in self { try item.validateNative(&budget) }
    }
}
