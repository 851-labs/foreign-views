import AppKit
import ForeignViewsModules
import Testing

@MainActor @Test func bindingBatchRejectsChangesToItsShapeAndPreservesTheOriginalCell() throws {
    func field(_ index: Int) -> NativeBindingUpdate {
        NativeBindingUpdate("input\(index)", index, event: "edit\(index)", revision: nil)
    }
    let full = try #require(try NativeBindingBatch.prepare((0..<64).map(field), previous: nil))
    #expect(throws: NativeModuleError.invalidBinding) {
        try NativeBindingBatch.prepare((0...64).map(field), previous: nil)
    }
    #expect(throws: NativeModuleError.invalidBinding) {
        try NativeBindingBatch.prepare([field(0)], previous: full)
    }

    var revisions: [Int] = []
    let context = NativeContext(mounted: { true }, bindings: full) { _, revision in revisions.append(revision) }
    #expect(context.boundValue("unknown", fallback: 90) == 90)
    let wrongType = context.binding("input0", fallback: "fallback")
    #expect(wrongType.wrappedValue == "fallback")
    wrongType.wrappedValue = "unsupported"
    #expect(context.boundValue("input0", fallback: -1) == 0)
    #expect(revisions.isEmpty)
    context.binding("input0", fallback: -1).wrappedValue = 17
    #expect(context.boundValue("input0", fallback: -1) == 17)
    #expect(revisions == [1])
}

@MainActor private final class LeafComponent: NativeComponent {
    typealias Options = String
    let view = NSView()
    init(context: NativeContext) {}
    func update(_ state: String) { view.toolTip = state }
}

@MainActor @Test func leafComponentDoesNotAdoptChildrenOrAcceptCommands() throws {
    let leaf = LeafComponent(context: NativeContext(mounted: { true }) { _, _ in Issue.record("Unexpected event") })
    leaf.update(try LeafComponent.prepare("ready", data: nil, previous: nil))
    let other = NSView()
    leaf.setChildren([other])
    #expect(!LeafComponent.acceptsChildren)
    #expect(LeafComponent.commandHandler == nil)
    #expect(leaf.view.toolTip == "ready")
    #expect(leaf.view.subviews.isEmpty)
    #expect(other.superview == nil)
    #expect(throws: NativeModuleError.invalidCommand) {
        try JSONDecoder().decode(LeafComponent.Command.self, from: Data(#"{"name":"undeclared"}"#.utf8))
    }
}

@MainActor private final class BadgeComponent: NativeComponent {
    typealias Options = String
    let view = NSView()
    private(set) var count = 0
    init(context: NativeContext) {}
    func update(_ state: String) { view.toolTip = state }
    func perform(_ count: Int) { self.count = count }
}

// A generated module adds the conformance. The author can omit the Command alias.
extension BadgeComponent: NativeCommandComponent {}

@MainActor @Test func componentInfersTypedCommandsFromItsHandler() throws {
    let badge = BadgeComponent(context: NativeContext(mounted: { true }) { _, _ in Issue.record("Unexpected event") })
    let handler = try #require(BadgeComponent.commandHandler)
    handler(badge, 12)
    #expect(badge.count == 12)
}

private enum ResetService: NativeService {
    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation {
        guard call.name == "reset" else { throw NativeModuleError.invalidCommand }
        try call.noValue()
        return NativeServiceOperation { try Task.checkCancellation() }
    }
}

@Test func serviceWithoutAResultReturnsJSONNull() async throws {
    let reply = try await NativeServiceOperation.perform(ResetService.self, input: Data(#"{"name":"reset"}"#.utf8))
    #expect(reply == Data("null".utf8))
}

private enum Percentage: NativeValueAdapter {
    static func decode(_ value: Int) -> Double { Double(value) / 100 }
    static func encode(_ value: Double) -> Int? { Int(exactly: value * 100) }
}

@MainActor @Test func adapterWithoutExtraValidationProjectsSignedScalars() throws {
    try NativeValues.validate(Percentage.self, -25)
    #expect(NativeValues.value(Percentage.self, -25) == -0.25)
}
