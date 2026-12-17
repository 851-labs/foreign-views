import Foundation

/// Generated service adapters map a bounded request to one explicitly
/// declared async Swift method. A service does not allocate a native view.
public protocol NativeService: Sendable {
    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation
}

/// Only an explicit failure crosses into script. Errors from other Swift
/// libraries may include paths, private data or implementation details.
public struct NativeServiceFailure: Error, Codable, Sendable {
    public let code: String
    public let message: String

    public init(_ code: String, _ message: String) {
        self.code = String(decoding: code.utf8.prefix(64), as: UTF8.self)
        self.message = String(decoding: message.utf8.prefix(2048), as: UTF8.self)
    }
}

public struct NativeServiceOperation: Sendable {
    private let run: @Sendable () async throws -> Data

    public init<T: Encodable & Sendable & NativeFieldValue>(_ action: @escaping @Sendable () async throws -> T) {
        run = {
            let value = try await action()
            try Task.checkCancellation()
            try checkNativeValue(value)
            return try JSONEncoder().encode(value)
        }
    }

    public init(_ action: @escaping @Sendable () async throws -> Void) {
        run = {
            try await action()
            return Data("null".utf8)
        }
    }

    private struct Request: Decodable {
        let call: NativeCall
        init(from decoder: Decoder) throws { call = try NativeCall(decoder) }
    }

    package static let limit = 256 * 1024

    /// Decode and encode off the UI thread. A method can still opt into
    /// @MainActor for a system API requiring main-thread access.
    @concurrent package static func perform(_ service: any NativeService.Type, input: Data) async throws -> Data {
        try Task.checkCancellation()
        let operation: NativeServiceOperation
        do { operation = try service.prepare(JSONDecoder().decode(Request.self, from: input).call) }
        catch { throw NativeServiceFailure("invalidInput", "Invalid method or service argument") }
        try Task.checkCancellation()
        let data = try await operation.run()
        guard data.count <= limit else { throw NativeServiceFailure("resultLimit", "Service reply exceeds 256 KiB") }
        return data
    }
}
