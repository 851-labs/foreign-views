import AppKit
import JavaScriptCore
import SwiftUI
import Testing
@testable import ForeignViewsEmbedded
import ForeignViewsNative

@MainActor private func waitForPanel(_ predicate: () -> Bool) async throws {
    let until = ContinuousClock.now + .seconds(5)
    while !predicate() {
        guard ContinuousClock.now < until else { throw ForeignViewError("Panel did not update in time") }
        try await Task.sleep(for: .milliseconds(10))
    }
}

@MainActor @Test func retainedJavaScriptCallbacksRejectWorkAfterTheirOwnerIsReleased() async throws {
    let js = try #require(JSContext())
    let host = try #require(JSValue(newObjectIn: js))
    var failures: [String] = []
    var worker: ScriptWorker? = ScriptWorker(accept: { _ in Issue.record("Unexpected commit"); return "" },
                                            output: { _ in Issue.record("Unexpected message") },
                                            failure: { failures.append($0) })
    weak let owner = worker
    worker?.installHost(host, in: js, version: 42, capabilities: "[]")
    js.exceptionHandler?(js, nil)
    try await waitForPanel { !failures.isEmpty }
    #expect(failures == ["Unknown script error"])

    worker = nil
    #expect(owner == nil)
    #expect(js.evaluateScript("__foreignHost.submit(new Uint8Array(8))")?.toString() == "The panel is closed")
    #expect(js.evaluateScript("__foreignHost.timer(1, 5, false)")?.toBool() == false)
}

@MainActor @Test func foreignViewUpdatesItsInputWithoutRemountingAndDisplaysScriptFailures() async throws {
    _ = NSApplication.shared
    let script = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".js")
    defer { try? FileManager.default.removeItem(at: script) }
    try """
        let count = 0;
        globalThis.__foreignPanel = {
          update(input) {
            if (input === "0") __foreignHost.fail("Invalid panel input");
            else __foreignHost.send(JSON.stringify([++count, JSON.parse(input)]));
          },
          dispose() {}
        };
        """.write(to: script, atomically: true, encoding: .utf8)
    let program = ForeignProgram<Int, [Int]>(script: script)
    var replies: [[Int]] = []
    func panel(_ value: Int) -> some View {
        ForeignView(program, input: value) { replies.append($0) }
    }
    let host = NSHostingView(rootView: panel(4))
    let window = WindowPresentation.hiddenWindow(rect: NSRect(x: 0, y: 0, width: 300, height: 80), style: .borderless)
    window.isReleasedWhenClosed = false
    defer { window.contentView = nil; window.close() }
    window.contentView = host
    host.layoutSubtreeIfNeeded()
    try await waitForPanel { !replies.isEmpty }
    host.rootView = panel(7)
    host.layoutSubtreeIfNeeded()
    try await waitForPanel { replies.count >= 2 }
    #expect(replies == [[1, 4], [2, 7]])

    let errorSize = NSHostingView(rootView: Text(verbatim: "Invalid panel input")).fittingSize
    host.rootView = panel(0)
    try await waitForPanel {
        host.layoutSubtreeIfNeeded()
        return host.fittingSize == errorSize
    }
    #expect(!window.isVisible)
    #expect(replies.count == 2)
}
