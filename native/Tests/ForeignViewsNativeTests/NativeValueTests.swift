import ForeignViewsModules
import SwiftUI
import Testing

@MainActor @Test func anUnsendableEditCannotAdvanceTheBindingRevision() throws {
    let initial = NativeBindingUpdate("text", "ok", event: "onEdit", revision: nil)
    let cells = try NativeBindingBatch([initial], previous: nil)
    var revisions: [Int] = []
    let context = NativeContext(mounted: { true }, bindings: cells) { _, revision in
        revisions.append(revision)
    }
    let field = context.binding("text", fallback: "")
    // Under 4 MiB of UTF-8, over 4 MiB when the event encodes control characters.
    field.wrappedValue = String(repeating: "\u{1}", count: 710_000)
    #expect(revisions.isEmpty)
    #expect(field.wrappedValue.count == 2)
    try NativeBindingBatch([NativeBindingUpdate("text", "restored", event:"onEdit", revision:0)],
                           previous: cells).commit()
    #expect(field.wrappedValue.count == 8)
    field.wrappedValue = "sent"
    #expect(revisions == [1])
    #expect(field.wrappedValue == "sent")
}

private enum VolumePercent: NativeValueAdapter {
    static func accepts(_ value: Int) -> Bool { (0...100).contains(value) }
    static func decode(_ value: Int) -> Double { Double(value) / 100 }
    static func encode(_ value: Double) -> Int? {
        guard value.isFinite, (-1...2).contains(value) else { return nil }
        return Int((value * 100).rounded())
    }
}

@MainActor @Test func swiftUIAndAppKitAdaptersShareTheValidatedRevisionedField() throws {
    var mounted = true
    var events: [(Int, String)] = []
    func update(_ n: Int, _ revision: Int = 0) -> NativeBindingUpdate {
        .init("level", n, event:"onLevel", revision:revision)
    }
    let cells = try NativeBindingBatch([update(20)], previous:nil)
    let context = NativeContext(mounted:{ mounted }, bindings:cells) { body, revision in
        events.append((revision, body))
    }
    let value = context.binding("level", fallback:0)
    let binding = NativeValues.binding(VolumePercent.self, value)
    #expect(binding.wrappedValue == 0.2)
    #expect(throws: NativeModuleError.invalidValue) { try NativeValues.validate(VolumePercent.self, 101) }
    try NativeValues.validate(VolumePercent.self, 100)
    binding.wrappedValue = .nan
    binding.wrappedValue = 1.5
    #expect(events.isEmpty)
    binding.wrappedValue = 0.669
    #expect(events.count == 1 && events[0].0 == 1 && events[0].1.contains(#""value":67"#))
    #expect(binding.wrappedValue == 0.67 && value.wrappedValue == 67)
    let edit = { (n:Double) in NativeValues.edit(VolumePercent.self, n, in:context, field:"level") }
    #expect(edit(-1) == 0.67)
    #expect(edit(0.671) == 0.67)
    #expect(edit(.infinity) == 0.67)
    #expect(events.count == 1)
    #expect(edit(0.9) == 0.9)
    #expect(events.count == 2 && events[1].0 == 2)
    try NativeBindingBatch([update(60,1)], previous:cells).commit()
    #expect(binding.wrappedValue == 0.9)
    try NativeBindingBatch([update(75,2)], previous:cells).commit()
    #expect(binding.wrappedValue == 0.75)
    mounted = false
    binding.wrappedValue = 0.25
    #expect(edit(0.5) == nil)
    #expect(binding.wrappedValue == 0.75 && events.count == 2)
}
