import AppKit
import Foundation
import SwiftUI
import Testing
@testable import ForeignViewsEmbedded
import ForeignViewsNative

@MainActor @Test func windowHooksCannotReopenAReleasedApplication() {
    func callbacks() -> ScriptWorker.WindowHooks { WindowDelegate().windowHooks }
    let hooks = callbacks()
    #expect(hooks.open("{}") == "Application closed")
    hooks.close()
}

// AppKit owns the process run loop and terminates the process on close. Re-enter
// just this test with a fresh, always-offscreen application for each lifecycle.
@Test func embeddedApplicationLifecycle() async throws {
    var environment = ProcessInfo.processInfo.environment
    if let mode = environment["FV_EMBEDDED_SCENARIO"] {
        // Enter the AppKit loop outside a main-queue block so signal sources and
        // deferred teardown can continue to run while the window is alive.
        RunLoop.main.perform { MainActor.assumeIsolated { runApplication(mode) } }
        try await Task.sleep(for: .seconds(10))
        exit(91)
    }
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
    defer { try? FileManager.default.removeItem(at: directory) }
    let bundleIndex = try #require(CommandLine.arguments.firstIndex(of: "--test-bundle-path"))
    let bundle = CommandLine.arguments[bundleIndex + 1]
    environment["FOREIGN_VIEWS_OFFSCREEN"] = "1"
    environment["FOREIGN_VIEWS_VISIBLE_TESTS"] = "0"
    let snapshot = directory.appendingPathComponent("standalone.png")
    environment["FOREIGN_VIEWS_SNAPSHOT_DELAY"] = "0.05"
    let profiles = environment["FV_NATIVE_COVERAGE_DIR"].map { URL(filePath: $0) }
        ?? environment["LLVM_PROFILE_FILE"].map { URL(filePath: $0).deletingLastPathComponent() }
    let script = directory.appendingPathComponent("Main.js")
    environment["FV_EMBEDDED_SCRIPT"] = script.path

    func check(_ mode: String, status: Int32, containing expected: String, program: String = "") throws {
        try program.write(to: script, atomically: true, encoding: .utf8)
        let child = Process()
        child.executableURL = URL(filePath: CommandLine.arguments[0])
        child.arguments = ["--test-bundle-path", bundle, "--filter", "embeddedApplicationLifecycle",
                           bundle, "--testing-library", "swift-testing"]
        environment["FV_EMBEDDED_SCENARIO"] = mode
        environment["FOREIGN_VIEWS_TRACE"] = mode == "trace" ? "1" : nil
        environment["FOREIGN_VIEWS_SNAPSHOT"] = mode == "window" ? snapshot.path : nil
        environment["LLVM_PROFILE_FILE"] = profiles?.appendingPathComponent("panel-\(mode)-%p.profraw").path
        child.environment = environment
        let output = Pipe()
        child.standardOutput = output
        child.standardError = output
        try child.run()
        let log = String(decoding: output.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        child.waitUntilExit()
        #expect(child.terminationReason == .exit)
        #expect(child.terminationStatus == status, "\(mode): \(log)")
        #expect(log.contains(expected), "\(mode): \(log)")
        #expect(log.contains("timed out while closing") == (mode == "stalled"), "\(mode): \(log)")
        #expect(!log.contains("LLVM Profile Error") && !log.contains("LLVM Profile Warning"), "\(mode): \(log)")
        if environment["FV_NATIVE_COVERAGE_DIR"] != nil, let profiles {
            let profile = profiles.appendingPathComponent("panel-\(mode)-\(child.processIdentifier).profraw")
            let size = try profile.resourceValues(forKeys: [.fileSizeKey]).fileSize
            #expect((size ?? 0) > 0, "Empty child profile for \(mode)")
        }
    }

    try check("unavailable", status: 1, containing: "unable to start offscreen")
    try check("disabled", status: 1, containing: "offscreen host was not enabled")
    try check("missing", status: 1, containing: "Missing bundled Resources/Main.js")
    try check("offscreen", status: 0, containing: "hidden SwiftUI content")
    try check("surface", status: 1, containing: "failed to create surface")
    try check("message", status: 1, containing: "no panel receiver", program: "__foreignHost.send('null')")
    try check("failed", status: 1, containing: "script fault", program: "__foreignHost.fail('script fault')")

    let program = """
        const host = __foreignHost
        const bytes = new Uint8Array(8)
        if (host.submit(bytes) !== "No active window") throw Error("accepted a premature commit")
        if (!host.open("{}").startsWith("Failed to open window")) throw Error("invalid spec accepted")
        const failure = host.open('{"title":"Test","width":180,"height":90,"host":"appkit"}')
        if (failure) throw Error(failure)
        if (!host.submit(bytes).startsWith("Swift rejected")) throw Error("invalid packet accepted")
        new DataView(bytes.buffer).setUint32(0, host.schema, true)
        globalThis.__foreignPanel = {
          event(...args) { host.log(JSON.stringify(args)); host.close() },
          dispose() {
            if (host.submit(bytes)) throw Error("rejected final commit")
            host.trace?.("disposed")
            host.log("app disposed")
          }
        }

        """
    try check("trace", status: 0, containing: "commit disposed", program: program + "host.close()")
    try check("event", status: 0, containing: #"[7,2,3,4,"ready"]"#, program: program)
    for mode in ["window", "menu", "signal", "terminate"] {
        try check(mode, status: 0, containing: "app disposed", program: program + "host.trace('ready')")
    }
    #if DEBUG
    let bytes = try Data(contentsOf: snapshot)
    #expect(bytes.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]))
    #endif
    try check("stalled", status: 1, containing: "timed out while closing", program: program + "host.close()")
}

@MainActor private func runApplication(_ mode: String) {
    let env = ProcessInfo.processInfo.environment
    guard OffscreenHost.isRequested, env["FOREIGN_VIEWS_VISIBLE_TESTS"] == "0",
          let path = env["FV_EMBEDDED_SCRIPT"] else { exit(92) }
    DispatchQueue.global().asyncAfter(deadline: .now() + 8) { exit(93) }
    switch mode {
    case "unavailable": Standalone.run(WindowDelegate(), prepare: { _ in false })
    case "disabled": OffscreenHost.run(size: .zero, prepare: { _ in false }) { EmptyView() }
    case "missing": Standalone.run()
    case "offscreen":
        let size = CGSize(width: 230, height: 95)
        DispatchQueue.main.async {
            guard NSApp.activationPolicy() == .accessory,
                  let window = NSApp.windows.first(where: { $0.contentView?.frame.size == size }),
                  !window.isVisible, !window.canBecomeKey else { exit(94) }
            print("hidden SwiftUI content")
            window.close()
        }
        OffscreenHost.run(size: size) { Color.orange }
    case "surface":
        let delegate = WindowDelegate(script: URL(filePath: path), makeSurface: { _ in
            throw ForeignViewError("failed to create surface")
        })
        Standalone.run(delegate)
    case "event":
        let delegate = WindowDelegate(script: URL(filePath: path), makeSurface: { send in
            let surface = try EmbeddedSurface(ownsWindow: true, send: send)
            DispatchQueue.main.async { send(7, 2, 3, 4, "ready") }
            return surface
        })
        Standalone.run(delegate)
    case "window", "menu", "signal", "terminate", "stalled":
        let delegate = WindowDelegate(script: URL(filePath: path), trace: { marker in
            if marker == "ready" { DispatchQueue.main.async { closeWindow(mode) } }
            if marker == "disposed", mode == "stalled" {
                // Hold the script queue during unmount without spinning a CPU.
                _ = DispatchSemaphore(value: 0).wait(timeout: .now() + 5)
            }
        })
        Standalone.run(delegate)
    default:
        let delegate = WindowDelegate(script: URL(filePath: path))
        Standalone.run(delegate)
    }
}

@MainActor private func closeWindow(_ mode: String) {
    guard let window = NSApp.windows.first(where: { $0.title == "Test" }),
          !window.isVisible, !window.canBecomeKey else { exit(95) }
    switch mode {
    case "signal": kill(getpid(), SIGTERM)
    case "terminate": NSApp.terminate(nil)
    case "menu":
        guard let menu = NSApp.mainMenu?.item(withTitle: "Window")?.submenu,
              let item = menu.item(withTitle: "Close"), let action = item.action, let target = item.target
        else { exit(96) }
        NSApp.sendAction(action, to: target, from: item)
    default:
        #if DEBUG
        EmbeddedDebug.snapshotIfRequested(window)
        guard let path = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_SNAPSHOT"] else { exit(97) }
        _ = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { timer in
            guard FileManager.default.fileExists(atPath: path) else { return }
            timer.invalidate()
            MainActor.assumeIsolated { window.close() }
        }
        #else
        window.close()
        #endif
    }
}
