import AppKit
import Combine
import ForeignViewsModules
import Foundation
import os
import SwiftUI
import Testing
@testable import ForeignViewsNative
@testable import ForeignViewsEmbedded

@MainActor private func until(_ check: () -> Bool) async throws {
    let deadline = ContinuousClock.now + .seconds(4)
    while !check() {
        if ContinuousClock.now > deadline { throw ForeignViewError("Embedded test timed out") }
        try await Task.sleep(for: .milliseconds(5))
    }
}

private func script(_ text: String) throws -> URL {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".js")
    try text.write(to: file, atomically: true, encoding: .utf8)
    return file
}

@MainActor @Test func privateSubarraysAndMessagesRouteToOneLifetime() async throws {
    let file = try script("""
        const host = globalThis.__foreignHost;
        globalThis.__foreignPanel = {
          update(json) {
            const bytes = new Uint8Array(48);
            const packet = new DataView(bytes.buffer, 7);
            packet.setUint32(0,host.schema,true);
            packet.setUint32(4,0,true);
            if (host.submit(bytes.subarray(7,15)) !== "") throw Error("offset");
            if (!host.submit(bytes.subarray(7,14))) throw Error("truncation");
            if (!host.submit(new Int32Array(3))) throw Error("type");
            host.send(json);
          },
          dispose() { host.send('"late"'); }
        };
    """)
    defer { try? FileManager.default.removeItem(at: file) }
    let session = PanelSession<String, String>()
    var received: [String] = []
    let sub = session.messages.sink { received.append($0) }
    defer { sub.cancel(); session.stop() }
    let program = ForeignProgram<String, String>(script: file)
    session.start(program, input: "☀️\0B")
    try await until { !received.isEmpty || session.problem != nil }
    #expect(session.problem == nil)
    #expect(received == ["☀️\0B"])
    let graph = { [weak surface = session.surface] in surface }
    session.update("queued for old window")
    session.stop()
    session.start(program, input: "new window")
    try await until { received.count >= 2 || session.problem != nil }
    #expect(graph() == nil)
    #expect(received == ["☀️\0B", "new window"])
}

private struct Incoming: Codable, Equatable { var title: String }
private struct Outgoing: Codable, Equatable { let title: String; let count: Int }

/// Run the same public compiler a Swift host uses. Keep the .js outputs in a
/// temporary directory and exercise the release versions of the renderers.
private func bundle(_ name: String) async throws -> URL {
    try await Task.detached {
        // Test sources live in packages/native/Tests/<target>.
        let repo = URL(filePath: #filePath).deletingLastPathComponent()
            .appending(path: "../../../..", directoryHint: .isDirectory).standardizedFileURL
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".js")
        let task = Process()
        task.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        task.currentDirectoryURL = repo
        task.arguments = ["bun", "tools/cli/embed.ts", "packages/core/tests/fixtures/embedded/" + name, file.path]
        task.standardOutput = FileHandle.nullDevice
        try task.run()
        task.waitUntilExit()
        guard task.terminationStatus == 0 else { throw ForeignViewError("Failed to bundle " + name) }
        return file
    }.value
}

@MainActor @Test(arguments: ["AppKit.ts", "React.tsx", "Solid.tsx"])
func rendererSurvivesSwiftInputAndRetainsTheNativeButton(_ file: String) async throws {
    let url = try await bundle(file)
    defer { try? FileManager.default.removeItem(at: url) }
    let session = PanelSession<Incoming, Outgoing>()
    var messages: [Outgoing] = []
    let subscription = session.messages.sink { messages.append($0) }
    defer { subscription.cancel(); session.stop() }
    session.start(ForeignProgram(script: url), input: Incoming(title: "Ocean 🐋"))
    try await until { messages.first != nil || session.problem != nil }
    try #require(session.problem == nil, "\(session.problem?.message ?? "")")
    #expect(messages == [Outgoing(title: "ready", count: 0)])
    let graph = try #require(session.surface)
    let el = try #require(graph.tree.root.children.first)
    let button = try #require(el.project(appKitParent: false).view as? NSButton)
    #expect(button.title == "Ocean 🐋 0")
    let action = try #require(button.action)
    #expect(button.sendAction(action, to: button.target))
    try await until { messages.count == 2 && button.title == "Ocean 🐋 1" || session.problem != nil }
    try #require(session.problem == nil, "\(session.problem?.message ?? "")")
    #expect(messages.last == Outgoing(title: "Ocean 🐋", count: 1))
    session.update(Incoming(title: "Lagoon"))
    try await until { button.title == "Lagoon 1" || session.problem != nil }
    try #require(session.problem == nil, "\(session.problem?.message ?? "")")
    #expect(graph.tree.root.children.first === el)
    #expect(button.sendAction(action, to: button.target))
    try await until { messages.count == 3 && button.title == "Lagoon 2" || session.problem != nil }
    #expect(session.problem == nil)
    #expect(messages.last == Outgoing(title: "Lagoon", count: 2))
    session.stop()
    #expect(!el.live)
    #expect(!graph.isMounted)
    #expect(button.target == nil && button.action == nil)
}

@MainActor @Test func failedScriptsAreLocalAndCanBeRetried() async throws {
    let good = try script("""
      globalThis.__foreignPanel = {
        update(json) { __foreignHost.send(json) }, dispose() {}
      };
    """)
    let broken = try script("throw new Error('bad first load')")
    let invalidMessage = try script("""
      globalThis.__foreignPanel = {
        update() { __foreignHost.send('{"wrong":true}') }, dispose() {}
      };
    """)
    let timerFault = try script("""
      globalThis.__foreignPanel = {
        update() { __foreignHost.timer(1, 2, false) },
        fire() { throw new Error("broken timer") }, dispose() {}
      };
    """)
    defer { for file in [good,broken,invalidMessage,timerFault] { try? FileManager.default.removeItem(at: file) } }
    let a = PanelSession<String, String>(), b = PanelSession<String, String>()
    var log: [String] = []
    let sub1 = a.messages.sink { log.append($0) }
    let sub2 = b.messages.sink { log.append($0) }
    defer { a.stop(); b.stop(); sub1.cancel(); sub2.cancel() }
    b.start(ForeignProgram(script: good), input: "first")
    for (url, message) in [(broken,"bad first load"),(invalidMessage,"Swift type"),(timerFault,"broken timer"),
                           (URL(string:"https://example.invalid/x.js")!,"local .js")] {
        a.start(ForeignProgram(script: url), input: "never")
        try await until { a.problem != nil }
        #expect(a.problem?.message.contains(message) == true)
        #expect(a.surface == nil)
    }
    b.update("second")
    try await until { log.count >= 2 }
    #expect(b.problem == nil)
    #expect(log == ["first","second"])
    a.start(ForeignProgram(script: good), input: "recovered")
    try await until { log.count == 3 || a.problem != nil }
    #expect(log.last == "recovered")
    #expect(a.problem == nil)
    a.update(String(repeating: "x", count: 4 * 1024 * 1024))
    #expect(a.problem?.message.contains("4 MiB") == true)
}

@MainActor @Test func embeddedSwiftUIUsesTheCurrentHandlerWithoutRemounting() async throws {
    _ = NSApplication.shared
    let url = try script("""
        let count = 0;
        globalThis.__foreignPanel = {
          update() { if (!count++) __foreignHost.timer(1, 12, true) },
          fire() { __foreignHost.send(String(++count)); },
          dispose() { __foreignHost.clear(1); }
        };
    """)
    defer { try? FileManager.default.removeItem(at: url) }
    let program = ForeignProgram<Int, Int>(script: url)
    var received: [(String, Int)] = []
    func panel(_ version: String) -> some View {
        ForeignView(program, input: 42) { value in received.append((version, value)) }
    }
    let host = NSHostingView(rootView: panel("one"))
    let window = NSWindow(contentRect: NSRect(x: 0,y: 0,width: 90,height: 48),
                          styleMask: .borderless, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    defer { window.close() }
    window.contentView = host
    host.layoutSubtreeIfNeeded()
    try await until { received.count >= 2 }
    host.rootView = panel("two")
    host.layoutSubtreeIfNeeded()
    try await until { received.last?.0 == "two" }
    let counts = received.map { $0.1 }
    #expect(received.first?.0 == "one")
    #expect(counts == Array(2..<(2 + counts.count)))
    window.contentView = nil
    try await Task.sleep(for: .milliseconds(80))
    let final = received.count
    try await Task.sleep(for: .milliseconds(80))
    #expect(received.count == final)
}

private enum EchoService: NativeService {
    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation {
        guard call.name == "echo" else { throw NativeModuleError.invalidCommand }
        let value = try call.value(String.self)
        return NativeServiceOperation {
            if value == "obsolete" { try await Task.sleep(for: .seconds(5)) }
            return value.uppercased()
        }
    }
}

@MainActor @Test func embeddedPanelsOwnTheirServiceRequests() async throws {
    let url = try await bundle("Service.ts")
    defer { try? FileManager.default.removeItem(at: url) }
    let program = ForeignProgram<String, String>(script: url) { registry in
        try registry.registerService("test.service@1", EchoService.self, contract: String(repeating: "a", count: 32))
    }
    let a = PanelSession<String, String>(), b = PanelSession<String, String>()
    var first = [String](), second = [String]()
    let aSub = a.messages.sink { first.append($0) }
    let bSub = b.messages.sink { second.append($0) }
    defer { aSub.cancel(); bSub.cancel(); a.stop(); b.stop() }
    a.start(program, input: "rêve")
    b.start(program, input: "sky")
    try await until { first.count == 2 && second.count == 2 || a.problem != nil || b.problem != nil }
    try #require(a.problem == nil && b.problem == nil, "\(a.problem?.message ?? "") \(b.problem?.message ?? "")")
    #expect(first == ["AbortError", "RÊVE"] && second == ["AbortError", "SKY"])
    let tree = try #require(a.surface?.tree)
    #expect(tree.elements.count == 2) // Root and the single visible text field.
    try await until { tree.services.count == 0 }
    a.update("obsolete")
    try await until { tree.services.count == 1 }
    a.stop()
    #expect(tree.services.count == 0)
    b.update("sea")
    try await until { second.count == 3 }
    #expect(second.last == "SEA" && first.count == 2)
    a.start(ForeignProgram(script: url), input: "missing")
    try await until { a.problem != nil }
    #expect(a.problem?.message.contains("test.service@1") == true)
    #expect(a.surface == nil)
}

@MainActor @Test func onlyTheStandaloneWorkerCanPresentAndFinishOneWindow() async throws {
    let file = try script("""
        const host = __foreignHost;
        if (host.open("window") || !host.open("second")) throw Error("window contract");
        if (host.trace || host.uuid() === host.uuid()) throw Error("window capabilities");
        globalThis.__foreignPanel = {
          update() { throw Error("A window has no panel input") },
          event() { host.close() },
          dispose() { host.submit(new Uint8Array(8)) }
        };
        """)
    defer { try? FileManager.default.removeItem(at: file) }
    var log = [String]()
    let hooks = ScriptWorker.WindowHooks(open: { log.append($0); return "" },
        close: { log.append("close") }, trace: nil)
    let worker = ScriptWorker(window: hooks, accept: { packet in
        log.append("end \(packet.count)")
        return ""
    }, output: { log.append($0) }, failure: { log.append("error " + $0) })
    worker.start(url: file, version: 1, capabilities: "[]", input: "")
    worker.event(id: 2, kind: 1, first: 0, second: 0, text: "")
    worker.close { log.append("disposed") }
    worker.event(id: 2, kind: 1, first: 0, second: 0, text: "")
    worker.close { log.append("done") }
    try await until { log.last == "done" }
    #expect(log == ["window", "close", "end 8", "disposed", "done"])

    let panel = try script("""
        const host = __foreignHost;
        if (host.open || host.close || host.trace) throw Error("Window API in panel");
        globalThis.__foreignPanel = { update: () => host.send("true"), dispose() {} };
        """)
    defer { try? FileManager.default.removeItem(at: panel) }
    let session = PanelSession<Bool, Bool>()
    let sub = session.messages.sink { log.append(String($0)) }
    defer { sub.cancel(); session.stop() }
    session.start(ForeignProgram(script: panel), input: false)
    try await until { log.last == "true" || session.problem != nil }
    #expect(session.problem == nil)
}

@MainActor @Test func standaloneTraceUsesAnOptInBoundedSink() async throws {
    let file = try script("""
        __foreignHost.open("trace");
        __foreignHost.trace('{"bytes":123}');
        __foreignHost.trace("x".repeat(8192));
        globalThis.__foreignPanel = { dispose() { __foreignHost.trace("disposed") } };
        """)
    defer { try? FileManager.default.removeItem(at: file) }
    let messages = OSAllocatedUnfairLock(initialState: [String]())
    let hooks = ScriptWorker.WindowHooks(open: { _ in "" }, close: {},
        trace: { text in messages.withLock { $0.append(text) } })
    var done = false
    let worker = ScriptWorker(window: hooks, accept: { _ in "" }, output: { _ in },
                              failure: { Issue.record("\($0)") })
    worker.start(url: file, version: 1, capabilities: "[]", input: "")
    worker.close { done = true }
    try await until { done }
    #expect(messages.withLock { $0 } == [#"{"bytes":123}"#, String(repeating: "x", count: 4096), "disposed"])
}

@MainActor @Test func standaloneRejectsPanelOnlyProgramsAndBadOptions() async throws {
    let file = try script("globalThis.__foreignPanel = { dispose() {} };")
    defer { try? FileManager.default.removeItem(at: file) }
    var issue: String?
    let hooks = ScriptWorker.WindowHooks(open: { _ in "" }, close: {}, trace: nil)
    let worker = ScriptWorker(window: hooks, accept: { _ in "" }, output: { _ in }, failure: { issue = $0 })
    defer { worker.close() }
    worker.start(url: file, version: 1, capabilities: "[]", input: "")
    try await until { issue != nil }
    #expect(issue?.contains("did not open a window") == true)

    final class Delegate: NSObject, NSWindowDelegate {}
    let delegate = Delegate()
    let panel = try EmbeddedSurface { _,_,_,_,_ in }
    let window = try EmbeddedSurface(ownsWindow: true) { _,_,_,_,_ in }
    defer { panel.dispose(); window.dispose() }
    #expect(throws: (any Error).self) {
        _ = try panel.makeWindow(#"{"title":"Try","width":300,"height":120}"#, delegate: delegate) {}
    }
    #expect(throws: (any Error).self) {
        _ = try window.makeWindow(#"{"title":"Try","width":0,"height":120}"#, delegate: delegate) {}
    }
}
