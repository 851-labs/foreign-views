import SwiftUI
import Testing
import WebKit
@testable import ForeignViewsNative

// NSHostingView creates the actual representable and its coordinator. The
// window never joins the desktop, even if a descendant requests focus.
@MainActor final class MountedSurface<Content: View> {
    let window: NSWindow
    let host: NSHostingView<Content>

    init(_ content: Content) {
        _ = NSApplication.shared
        let rect = CGRect(x: 0, y: 0, width: 200, height: 100)
        window = WindowPresentation.hiddenWindow(rect: rect, style: .borderless)
        window.isReleasedWhenClosed = false
        host = NSHostingView(rootView: content)
        host.sizingOptions = []
        window.contentView = host
        host.layoutSubtreeIfNeeded()
    }

    func update(_ content: Content) {
        host.rootView = content
        host.layoutSubtreeIfNeeded()
    }

    func find<T: NSView>(_ type: T.Type) -> T? {
        func visit(_ view: NSView) -> T? {
            if let match = view as? T { return match }
            for child in view.subviews {
                if let match = visit(child) { return match }
            }
            return nil
        }
        return visit(host)
    }

    func close() {
        #expect(!window.isKeyWindow && !window.isVisible)
        window.contentView = nil
        window.close()
    }
}

@MainActor
struct HostedSurfaceTests {
    @Test func materialChangesReuseTheNativeBackdrop() throws {
        let scene = MountedSurface(VisualMaterial(name: "sidebar"))
        defer { scene.close() }
        let view = try #require(scene.find(NSVisualEffectView.self))
        #expect(view.material == .sidebar && view.blendingMode == .behindWindow)
        let cases: [(String, NSVisualEffectView.Material, NSVisualEffectView.BlendingMode)] = [
            ("headerView", .headerView, .withinWindow),
            ("underWindowBackground", .underWindowBackground, .behindWindow),
            ("popover", .popover, .withinWindow),
        ]
        for (name, material, mode) in cases {
            scene.update(VisualMaterial(name: name))
            #expect(scene.find(NSVisualEffectView.self) === view)
            #expect(view.material == material && view.blendingMode == mode)
        }
    }

    @Test func defaultMotionAndInterpolatedBubbleCorners() {
        let props = Props(animation: "spring")
        #expect(MotionTarget(props).offset == .zero)
        #expect(props.nativeAnimation == .spring(duration: 0.35, bounce: 0))
        let rect = CGRect(x: 0, y: 0, width: 100, height: 40)
        let corner = CGPoint(x: 1, y: 1)
        var bubble = MessageBubble(radius: 0, leading: false)
        #expect(bubble.path(in: rect).contains(corner))
        bubble.animatableData += 16
        #expect(bubble.radius == 16)
        #expect(!bubble.path(in: rect).contains(corner))
    }

    @Test func imageFittingAndFillingRenderLocalPixelsAndBrokenDataShowsAPlaceholder() throws {
        let context = try #require(CGContext(data: nil, width: 8, height: 4, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        context.setFillColor(red: 1, green: 0, blue: 0, alpha: 1)
        context.fill(CGRect(x: 0, y: 0, width: 8, height: 4))
        let source = NSBitmapImageRep(cgImage: try #require(context.makeImage()))
        let png = try #require(source.representation(using: .png, properties: [:])).base64EncodedString()
        func render(_ source: String, fill: Bool, label: String?) throws -> NSBitmapImageRep {
            let view = EmbeddedImage(source: source, fill: fill, label: label)
                .frame(width: 40, height: 40).clipped().background(Color.blue)
            let renderer = ImageRenderer(content: view)
            return NSBitmapImageRep(cgImage: try #require(renderer.cgImage))
        }
        func color(_ bitmap: NSBitmapImageRep, at y: Int) throws -> NSColor {
            try #require(bitmap.colorAt(x: 20, y: y)?.usingColorSpace(.sRGB))
        }
        let fit = try render(png, fill: false, label: "Wide image")
        let fill = try render(png, fill: true, label: nil)
        #expect(try color(fit, at: 20).redComponent > 0.9)
        #expect(try color(fit, at: 2).blueComponent > 0.8)
        #expect(try color(fill, at: 2).redComponent > 0.9)
        let fallback = try render("invalid image", fill: false, label: nil)
        let background = try color(fallback, at: 0)
        let column = try (0..<40).map { try color(fallback, at: $0) }
        #expect(column.contains { $0 != background })
    }

    @Test func standaloneSurfaceOpensOnlyOnceAfterDecodingValidOptions() throws {
        final class Delegate: NSObject, NSWindowDelegate {}
        let delegate = Delegate()
        let originalMenu = NSApplication.shared.mainMenu
        let surface = try EmbeddedSurface(ownsWindow: true) { _, _, _, _, _ in }
        defer { surface.dispose(); NSApplication.shared.mainMenu = originalMenu }
        let spec = #"{"title":"Local panel","width":240,"height":120}"#
        #expect(throws: (any Error).self) { try surface.makeWindow("{}", delegate: delegate) {} }
        let window = try surface.makeWindow(spec, delegate: delegate) {}
        defer { window.close() }
        if WindowPresentation.offscreen { surface.show(window) }
        #expect(!window.isVisible && !window.isKeyWindow)
        #expect(window.title == "Local panel")
        #expect(window.contentView?.bounds.size == CGSize(width: 240, height: 120))
        #expect(throws: WireError.self) { try surface.makeWindow(spec, delegate: delegate) {} }
    }

    @Test func surfacePreservesMultibyteTextAndNulsAcrossTheBorrowedBuffer() throws {
        var events: [(UInt32, UInt32, String)] = []
        let surface = try EmbeddedSurface { id, kind, _, _, text in events.append((id, kind, text)) }
        defer { surface.dispose() }
        try surface.apply(Data(packet(create(9, .field), splice(0, 0, 0, [9]))))
        let field = try #require(surface.tree.elements[9])
        let value = "日本語\0🌊"
        field.binding(\.text, fallback: "").wrappedValue = value
        field.emit(.submit)
        #expect(events.map(\.0) == [9, 9])
        #expect(events.map(\.1) == [EventID.text.rawValue, EventID.submit.rawValue])
        #expect(events.map(\.2) == [value, ""])
    }

    @Test func localWebContentRequiresOptInAndDeliversEachChangedPayloadOnce() async throws {
        var received: [String] = []
        let element = Element(id: 2, kind: .web) { _, event, _, _, bytes, count in
            #expect(event == EventID.message.rawValue)
            received.append(String(decoding: UnsafeRawBufferPointer(start: bytes, count: Int(count)), as: UTF8.self))
        }
        let html = """
            <title>Local</title>
            <script>
            const send = value => window.webkit.messageHandlers.foreignViews.postMessage(value)
            document.title = "Interactive"
            send({not: "a string"})
            send("🌊".repeat(16385))
            window.addEventListener("foreignViews", e => send(e.detail))
            </script>
            """
        var props = Props(html: html, payload: "First ' 🌊")
        let scene = MountedSurface(LocalWebView(element: element, props: props))
        defer { scene.close() }
        let view = try #require(scene.find(WKWebView.self))
        let bridge = try #require(view.navigationDelegate as? LocalWebView.Coordinator)
        func waitFor(_ condition: () -> Bool) async throws {
            let deadline = ContinuousClock.now + .seconds(8)
            while !condition() && ContinuousClock.now < deadline {
                try await Task.sleep(for: .milliseconds(10))
            }
            try #require(condition())
        }
        #expect(!view.configuration.websiteDataStore.isPersistent)
        #expect(!view.configuration.preferences.javaScriptCanOpenWindowsAutomatically)
        try await waitFor { bridge.loaded && view.title == "Local" }
        #expect(received.isEmpty && bridge.previous == nil)
        let first = bridge.navigation
        props.interactive = true
        scene.update(LocalWebView(element: element, props: props))
        try #require(first !== bridge.navigation)
        try await waitFor { !received.isEmpty }
        #expect(view.title == "Interactive")
        #expect(received == ["First ' 🌊"])
        let current = bridge.navigation
        scene.update(LocalWebView(element: element, props: props))
        props.payload = "Second"
        scene.update(LocalWebView(element: element, props: props))
        try await waitFor { received.last == "Second" }
        #expect(received == ["First ' 🌊", "Second"])
        #expect(bridge.navigation === current)
        scene.update(LocalWebView(element: element, props: Props()))
        try await waitFor { bridge.loaded && bridge.navigation !== current }
        #expect(bridge.html == "" && !bridge.interactive)
        #expect(bridge.previous == nil && bridge.pending == nil)
        LocalWebView.dismantleNSView(view, coordinator: bridge)
        #expect(view.navigationDelegate == nil && !view.isLoading)
    }
}
