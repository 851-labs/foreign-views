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
