import AppKit
import Darwin
import Testing
@testable import ForeignViewsNative

private let windowJSON = #"{"title":"Bridge","width":360,"height":180,"host":"appkit","inspect":true}"#
@MainActor private var presses: [UInt32] = []
@MainActor private var unmounted: [Bool] = []

private func openWindow(_ options: String = windowJSON) -> Int32 {
    options.withCString { json in
        uiOpen(json) { id, kind, _, _, bytes, count in
            guard kind == EventID.native.rawValue, let bytes else { return }
            let data = Data(bytes: bytes, count: Int(count))
            let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            if payload?["name"] as? String == "onPress" {
                MainActor.assumeIsolated { presses.append(id) }
            }
        }
    }
}

// The C caller lends these buffers to the main actor synchronously. No entry
// point retains them or returns until the main actor has finished using them.
private func readModules(_ bytes: inout [UInt8], capacity: UInt32) -> Int32 {
    bytes.withUnsafeMutableBytes { bytes in
        nonisolated(unsafe) let base = bytes.baseAddress
        return uiModules(base, capacity)
    }
}

private func sendPacket(_ bytes: [UInt8]) -> Int32 {
    bytes.withUnsafeBytes { bytes in
        nonisolated(unsafe) let base = bytes.baseAddress!
        return uiApply(base, UInt32(bytes.count))
    }
}

private func geometry(_ id: UInt32, point: CGPoint? = nil) -> [Double]? {
    var result = [Double](repeating: -1, count: 5)
    let status = result.withUnsafeMutableBufferPointer { output in
        nonisolated(unsafe) let base = output.baseAddress
        return uiGeometry(point == nil ? 0 : 1, id, Double(point?.x ?? 0), Double(point?.y ?? 0), base)
    }
    return status == 1 ? result : nil
}

@MainActor
private func verifyHandshake() throws {
    let host = ForeignViewsNative.Host.shared
    #expect(uiVersion() == schemaVersion)
    let size = uiModules(nil, 0)
    try #require(size > 1)
    var bytes = [UInt8](repeating: 0xff, count: Int(size) + 1)
    let needed = readModules(&bytes, capacity: UInt32(size - 1))
    #expect(needed == size)
    #expect(bytes.allSatisfy { $0 == 0xff })
    let copied = readModules(&bytes, capacity: UInt32(size))
    #expect(copied == size)
    #expect(bytes.removeLast() == 0xff)
    let items = try #require(JSONSerialization.jsonObject(with: Data(bytes)) as? [[String: Any]])
    #expect(items.compactMap { $0["name"] as? String }.contains("appkit.button@1"))

    #expect(openWindow("{}") == 0)
    let installed = host.registry
    defer { host.registry = installed }
    host.registry = Result {
        let registry = try NativeRegistry.installed()
        try registry.register("appkit.button@1", ButtonControl.self)
        return registry
    }
    #expect(uiModules(nil, 0) == -1)
    #expect(openWindow() == 0)
    #expect(host.window == nil)
}

@MainActor
private func verifyPacketsAndEvents() throws {
    let host = ForeignViewsNative.Host.shared
    #expect(uiRequestClose() == 0)
    #expect(uiWakeFD() == -1)
    #expect(sendPacket(packet()) == 0)
    #expect(geometry(0) == nil)
    uiReport("Before launch")
    #expect(host.notice.message == "Before launch")
    uiReport("")
    try #require(openWindow() == 1)
    defer { uiClose() }
    let window = try #require(host.window)
    #expect(!window.isVisible)
    #expect(openWindow() == 0)
    #expect(host.window === window)
    #expect(uiWait(0) == 1)
    let fd = uiWakeFD()
    try #require(fd >= 0)
    defer { close(fd) }
    #expect(uiWakeFD() == -1)

    #expect(sendPacket([0]) == 0)
    #expect(sendPacket(packet()) == 1)
    let button = create(7, .native, [field(.nativeType, "appkit.button@1"),
                                    field(.nativeConfig, #"{"title":"Add one"}"#)])
    try #require(sendPacket(packet(button, splice(0, 0, 0, [7]))) == 1)
    let content = try #require(window.contentView)
    content.layoutSubtreeIfNeeded()
    let control = try #require(content.subviews.first as? NSButton)
    #expect(control.title == "Add one")
    #expect(sendPacket(packet(patch(999, [text("Unknown")]))) == 0)
    #expect(control.title == "Add one")
    #if DEBUG
    #expect(!host.firstFrame)
    #expect(uiGeometry(0, 7, 0, 0, nil) == 0)
    #expect(geometry(999) == nil)
    #expect(geometry(7, point: CGPoint(x: -1, y: 2)) == nil)
    #expect(geometry(7, point: CGPoint(x: CGFloat.nan, y: 2)) == nil)
    let frame = try #require(geometry(7))
    #expect(frame == [7, 0, 0, 360, 180])
    #expect(geometry(0, point: CGPoint(x: 180, y: 90)) == frame)
    uiReport("Syntax error")
    let banner = try #require(content.subviews.last as? NSStackView)
    #expect((banner.views.first as? NSTextField)?.stringValue == "Syntax error")
    uiReport("")
    #expect(banner.superview == nil)
    #else
    #expect(geometry(7) == nil)
    uiReport("Syntax error")
    #expect(host.notice.message == "Syntax error")
    uiReport("")
    #endif

    presses = []
    let action = try #require(control.action)
    #expect(control.sendAction(action, to: control.target))
    #expect(presses.isEmpty)
    var byte: UInt8 = 0
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 1)
    #expect(uiStep() == 1)
    #expect(presses == [7])

    // An input waiting for the next step must not call back after unmount.
    #expect(control.sendAction(action, to: control.target))
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 1)
    unmounted = []
    uiDirectQuit {
        MainActor.assumeIsolated {
            unmounted.append(ForeignViewsNative.Host.shared.tree != nil)
            uiClose() // Unmount may synchronously release the native window.
        }
    }
    let app = NSApplication.shared
    #expect(host.applicationShouldTerminate(app) == .terminateNow)
    #expect(unmounted == [true])
    #expect(host.tree == nil)
    #expect(app.delegate !== host)
    #expect(uiStep() == 0)
    #expect(presses == [7])
    #expect(uiWait(0) == 0)
    #expect(uiRequestClose() == 0)
    #expect(window.contentViewController == nil)
    #expect(control.target == nil)
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 0)
    #expect(host.applicationShouldTerminate(app) == .terminateNow)
    #expect(unmounted == [true])
}

@MainActor
private func mountWorker() throws -> ForeignViewsNative.Host {
    let host = ForeignViewsNative.Host.shared
    let spec = try WindowSpec.decode(Data(windowJSON.utf8))
    host.open(spec, registry: try host.registry.get(), sink: { _, _, _, _, _, _ in }, worker: true)
    return host
}

@MainActor
private func verifyCloseRequests() throws {
    let host = try mountWorker()
    defer { uiClose() }
    let fd = uiWakeFD()
    try #require(fd >= 0)
    defer { close(fd) }
    #expect(uiRequestClose() == 1)
    var byte: UInt8 = 0
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 1)
    #expect(uiStep() == 0)
    uiClose()
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 0)
    let app = NSApplication.shared
    // Invoke the bridge's own Window > Close action, never NSApplication.terminate.
    _ = try mountWorker()
    let close = try #require(app.mainMenu?.item(withTitle: "Window")?.submenu?.item(withTitle: "Close"))
    let menus = try #require(close.target as? ApplicationMenus)
    let action = try #require(close.action)
    _ = menus.perform(action)
    #expect(!host.running)
    #expect(unmounted == [true])
}

@MainActor
private func verifyWorkerShutdown(timeout: Bool, previous: Timer? = nil) throws -> Timer {
    let host = try mountWorker()
    defer { uiClose() }
    let fd = uiWakeFD()
    try #require(fd >= 0)
    defer { close(fd) }
    var replies: [Bool] = []
    let disposition = host.shouldTerminate { decision in
        replies.append(decision)
        uiClose() // The pending reply must be consumed before invoking user code.
    }
    #expect(disposition == .terminateLater)
    let deadline = try #require(host.pendingQuit?.deadline)
    #expect(host.shouldTerminate(reply: { _ in Issue.record("Replaced pending quit") }) == .terminateLater)
    #expect(host.pendingQuit?.deadline === deadline)
    #expect(replies.isEmpty)
    var byte: UInt8 = 0
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 1)
    #expect(uiStep() == 0)
    // The previous worker's timer cannot end a later shutdown prematurely.
    previous?.fire()
    #expect(host.window != nil)
    #expect(replies.isEmpty)
    if timeout { deadline.fire() } else { uiClose() }
    #expect(replies == [true])
    #expect(!deadline.isValid)
    #expect(host.window == nil)
    #expect(host.pendingQuit == nil)
    #expect(recv(fd, &byte, 1, MSG_DONTWAIT) == 0)
    return deadline
}

@Test func bridgeLifecycle() async throws {
    try await inIsolatedApplication("bridgeLifecycle") {
        try verifyHandshake()
        try verifyPacketsAndEvents()
        try verifyCloseRequests()
        let oldDeadline = try verifyWorkerShutdown(timeout: false)
        _ = try verifyWorkerShutdown(timeout: true, previous: oldDeadline)
    }
}
