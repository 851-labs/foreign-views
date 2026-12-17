import Foundation
import Testing
import ForeignViewsModules
@testable import ForeignViewsNative

// Hold one reply until its peers finish, independently of executor scheduling.
// Cancelling a request also wakes the stream. Return a value anyway so the
// host must suppress the cancelled reply.
@MainActor private final class HeldReply {
    private let signal = AsyncStream<Void>.makeStream()
    private(set) var started = false
    private(set) var wasCancelled: Bool?

    func wait() async -> Int {
        started = true
        var iterator = signal.stream.makeAsyncIterator()
        _ = await iterator.next()
        wasCancelled = Task.isCancelled
        return 42
    }

    func release() { signal.continuation.finish() }
}

private enum ProbeService: NativeService {
    @TaskLocal static var held: HeldReply?

    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation {
        switch call.name {
        case "echo":
            let value = try call.value(String.self)
            return NativeServiceOperation { value }
        case "hold":
            let n = try call.value(Int.self)
            return NativeServiceOperation {
                try await Task.sleep(for: .milliseconds(n))
                return n
            }
        case "gated":
            guard let held else { throw NativeModuleError.invalidCommand }
            return NativeServiceOperation { await held.wait() }
        case "ping":
            try call.noValue()
            return NativeServiceOperation { () -> Void in }
        case "fail":
            return NativeServiceOperation { () -> Void in throw NativeServiceFailure("test", "Try something else") }
        case "system":
            return NativeServiceOperation { () -> Void in throw CocoaError(.fileReadNoPermission) }
        case "tooLong":
            return NativeServiceOperation { String(repeating: "b", count: 262_145) }
        case "invalid":
            return NativeServiceOperation { Double.nan }
        case "whereAmI":
            let preparedOnMain = Thread.isMainThread
            return NativeServiceOperation { preparedOnMain }
        default:
            throw NativeModuleError.invalidCommand
        }
    }
}

private let serviceID = "test.service@1"
private let fingerprint = String(repeating: "a", count: 32)
private func request(_ id: UInt32, _ input: String, name: String = serviceID, stamp: String = fingerprint) -> [UInt8] {
    func lengthPrefixed(_ s: String) -> [UInt8] { le(UInt32(s.utf8.count)) + Array(s.utf8) }
    return [5] + le(id) + lengthPrefixed(name) + lengthPrefixed(stamp) + lengthPrefixed(input)
}
private func cancel(_ id: UInt32) -> [UInt8] { [6] + le(id) }

@MainActor private func waitForService(_ message: Comment, until ready: () -> Bool) async throws {
    let deadline = ContinuousClock.now + .seconds(15)
    while !ready() {
        try #require(ContinuousClock.now < deadline, message)
        try await Task.sleep(for: .milliseconds(5))
    }
}

@MainActor private final class ServiceHost {
    let registry = NativeRegistry()
    var results: [(id: Int, status: Int, text: String)] = []
    lazy var tree = Tree(registry: registry) { [weak self] id, kind, first, second, bytes, count in
        #expect(id == 0 && kind == EventID.serviceReply.rawValue)
        let text = String(decoding: UnsafeRawBufferPointer(start: bytes, count: Int(count)), as: UTF8.self)
        self?.results.append((Int(first), Int(second), text))
    }
    init() throws { try registry.registerService(serviceID, ProbeService.self, contract: fingerprint) }
    func holdReply(_ id: UInt32) throws -> HeldReply {
        let reply = HeldReply()
        try ProbeService.$held.withValue(reply) {
            try apply(packet(request(id, #"{"name":"gated"}"#)), to: tree)
        }
        return reply
    }
    func drain() async throws {
        try await waitForService("Pending service calls did not drain") { tree.services.count == 0 }
    }
}

@Test @MainActor func servicePacketsAreStandaloneAndValidatedBeforeScheduling() throws {
    let host = try ServiceHost()
    let registry = host.registry
    let tree = host.tree
    defer { tree.dispose() }
    #expect(registry.capabilities.first?.kind == "service")
    #expect(throws: WireError.self) { try registry.registerService(serviceID, ProbeService.self, contract: fingerprint) }
    #expect(throws: WireError.self) { try registry.register(serviceID, StackControl.self) }
    #expect(throws: WireError.self) { try registry.registerService("test.other@1", ProbeService.self, contract: "bad") }
    let call = request(1, #"{"name":"ping"}"#)
    let frame = packet(call)
    for n in 0..<frame.count {
        #expect(throws: WireError.self) { try apply(Array(frame.prefix(n)), to: tree) }
    }
    for invalid in [
        frame + [0], packet(cancel(1)) + [0], packet(call, cancel(1)),
        packet(create(1, .text), splice(0,0,0,[1]), call), packet(call, create(2, .text)),
        packet(request(0, "{}")), packet(request(1, "{}", stamp: "other")),
        packet(request(1, "{}", name: "test.unknown@1")), packet(request(1, String(repeating: "a", count: 262_145))),
        packet(create(1,.native,[field(.nativeType,serviceID),field(.nativeConfig,"{}")]),splice(0,0,0,[1]))
    ] {
        #expect(throws: WireError.self) { try apply(invalid, to: tree) }
        #expect(tree.services.count == 0 && tree.elements.count == 1)
    }
    for id: UInt32 in 1...64 { try apply(packet(request(id, #"{"name":"hold","value":500}"#)), to: tree) }
    #expect(throws: WireError.self) { try apply(packet(request(65, "{}")), to: tree) }
    #expect(tree.services.count == 64)
    tree.dispose()
    #expect(tree.services.count == 0)
    #expect(throws: WireError.self) { try apply(packet(request(66, "{}")), to: tree) }
}

@Test @MainActor func servicesKeepRepliesIndependentAndHandleCancellation() async throws {
    let a = try ServiceHost(), b = try ServiceHost()
    defer { a.tree.dispose(); b.tree.dispose() }
    let first = try a.holdReply(1)
    try apply(packet(request(1, #"{"name":"echo","value":"æ\u0000☕"}"#)), to: b.tree)
    try apply(packet(request(2, #"{"name":"ping"}"#)), to: a.tree)
    _ = try a.holdReply(3)
    try apply(packet(cancel(3)), to: a.tree)
    try apply(packet(request(4, #"{"name":"whereAmI"}"#)), to: a.tree)
    try await waitForService("The other requests should finish while request 1 is held") {
        first.started && a.tree.services.count == 1
    }
    try await b.drain()
    #expect(a.results.count == 2 && b.results.count == 1)
    first.release()
    try await a.drain()
    #expect(a.results.count == 3 && a.results.last?.id == 1)
    #expect(first.wasCancelled == false && a.results.last?.text == "42")
    #expect(a.results.first { $0.id == 2 }?.text == "null")
    #expect(a.results.first { $0.id == 4 }?.text == "false")
    #expect(a.results.allSatisfy { $0.status == 0 })
    let text = try #require(b.results.first?.text)
    #expect(try JSONDecoder().decode(String.self, from: Data(text.utf8)) == "æ\u{0}☕")
    #expect(throws: WireError.self) { try apply(packet(request(1, "{}")), to: a.tree) }
    try apply(packet(cancel(1)), to: a.tree)
    let pending = try a.holdReply(5)
    try await waitForService("Request 5 never started") { pending.started }
    a.tree.dispose()
    try await waitForService("Request 5 did not finish after disposal") { pending.wasCancelled != nil }
    #expect(pending.wasCancelled == true)
    #expect(a.results.count == 3)
}

@Test @MainActor func serviceFailuresAreBoundedAndDoNotLeakSystemErrors() async throws {
    let host = try ServiceHost()
    defer { host.tree.dispose() }
    let tests = [
        (#"{"name":"echo","value":42}"#, "invalidInput"),
        (#"{"name":"hold","value":9007199254740992}"#, "invalidInput"),
        (#"{"name":"ping","value":"not empty"}"#, "invalidInput"),
        (#"{"name":"noSuchMethod"}"#, "invalidInput"),
        (#"{"name":"fail"}"#, "test"), (#"{"name":"system"}"#, "failed"),
        (#"{"name":"tooLong"}"#, "resultLimit"), (#"{"name":"invalid"}"#, "failed"),
    ]
    for (index, item) in tests.enumerated() { try apply(packet(request(UInt32(index+1), item.0)), to: host.tree) }
    try await host.drain()
    #expect(host.results.count == tests.count)
    for response in host.results {
        #expect(response.status == 1)
        let issue = try JSONDecoder().decode(NativeServiceFailure.self, from: Data(response.text.utf8))
        #expect(issue.code == tests[response.id-1].1)
        if issue.code == "failed" { #expect(issue.message == "Native service failed") }
    }
}
