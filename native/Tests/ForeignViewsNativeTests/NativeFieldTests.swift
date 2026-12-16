import Testing
import SwiftUI
import ForeignViewsModules
@testable import ForeignViewsNative

private struct Datum: Codable, NativeFieldValue, Sendable {
    let label: String?
    let counts: [Int]

    func validateNative(_ budget: inout NativeBudget) throws {
        try budget.take()
        try label.validateNative(&budget)
        try counts.validateNative(&budget)
    }
}

private struct Dataset: Decodable, NativeFieldValue, Sendable {
    let samples: [Datum]

    func validateNative(_ budget: inout NativeBudget) throws {
        try samples.validateNative(&budget)
    }
}

private enum SampleChart: NativeSwiftComponent {
    static let acceptsChildren = false
    static func body(_ options: Dataset, context: NativeContext, children: NativeChildren) -> some View {
        Text(String(options.samples.count))
    }
}

private struct Operation: Decodable {
    let source: Datum
    init(from decoder: Decoder) throws {
        source = try NativeCall(decoder).value(Datum.self)
    }
}

@Test @MainActor func validateRecordsBeforePreparingSwiftUIOrDeliveringCommandsAndEvents() throws {
    let registry = NativeRegistry()
    try registry.registerSwiftUI("test.sample@1", SampleChart.self)
    let valid = Datum(label: "🚉", counts: [9_007_199_254_740_991,-23])
    let bad = Datum(label: nil, counts: [9_007_199_254_740_992])
    func prepare(_ input: [Datum]) throws -> NativeRecipe {
        let data = try JSONEncoder().encode(["samples": input])
        return try registry.prepare(Props(nativeType: "test.sample@1",
            nativeConfig: String(decoding: data, as: UTF8.self)), previous: nil)
    }
    let recipe = try prepare([valid])
    #expect((recipe.state as? Dataset)?.samples.first?.label == "🚉")
    #expect(throws: NativeModuleError.self) { try prepare([bad]) }
    let command = Data(#"{"name":"jump","value":{"counts":[9007199254740992]}}"#.utf8)
    #expect(throws: NativeModuleError.self) { try JSONDecoder().decode(Operation.self, from: command) }
    var events: [String] = []
    let context = NativeContext(mounted: { true }) { value, _ in events.append(value) }
    context.emit("onData", [bad])
    context.emit("onData", Array(repeating: valid, count: 4097))
    context.emit("onData", [valid])
    #expect(events.count == 1)
    #expect(events.first?.contains("🚉") == true)
}

@Test func nestedNativeDataUsesASharedBudget() throws {
    try checkNativeValue(Array(repeating: 0, count: 4096))
    #expect(throws: NativeModuleError.self) { try checkNativeValue(Array(repeating: 0, count: 4097)) }
    #expect(throws: NativeModuleError.self) { try checkNativeValue([Double.nan]) }
    #expect(throws: NativeModuleError.self) { try checkNativeValue([Double.infinity]) }
    let batch = Datum(label: nil, counts: Array(repeating: 1, count: 4096))
    try checkNativeValue(Array(repeating: batch, count: 15))
    #expect(throws: NativeModuleError.self) { try checkNativeValue(Array(repeating: batch, count: 16)) }
    let label = String(repeating: "a", count: 1024)
    #expect(throws: NativeModuleError.self) { try checkNativeValue(Array(repeating: label + "!", count: 4096)) }
}
