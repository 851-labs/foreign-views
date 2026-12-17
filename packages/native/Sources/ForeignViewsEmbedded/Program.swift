import ForeignViewsModules
import Foundation

/// A bundled TypeScript component with a Swift input and message type.
/// Use bun run embed to compile the referenced resource.
public struct ForeignProgram<Input: Encodable & Equatable & Sendable, Message: Decodable & Sendable> {
    let script: URL
    let install: @MainActor (any NativeRegistrar) throws -> Void

    public init(script: URL, install: @escaping @MainActor (any NativeRegistrar) throws -> Void = { _ in }) {
        self.script = script
        self.install = install
    }
}

public struct ForeignViewError: LocalizedError, Sendable {
    public let message: String
    public var errorDescription: String? { message }
    init(_ message: String) { self.message = String(message.prefix(4096)) }
}
