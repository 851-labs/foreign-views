import MetalKit
import SwiftUI
import Testing
import UniformTypeIdentifiers
@testable import ForeignViewsNative

// Encode the live pointer and first uniform directly into the frame.
private let pointerShader = """
    fragment float4 fvFragment(FVVertex v [[stage_in]], constant FVFrame &f [[buffer(0)]]) {
        return float4(f.pointer, f.params[0], 1.0);
    }
    """

@MainActor private final class MetalEvents {
    var messages: [(event: EventID, x: Double, y: Double, text: String)] = []
    lazy var element = Element(id: 12, kind: .metal) { [weak self] _, kind, x, y, bytes, count in
        guard let event = EventID(rawValue: kind) else { Issue.record("Unknown Metal event"); return }
        let text = String(decoding: UnsafeRawBufferPointer(start: bytes, count: Int(count)), as: UTF8.self)
        self?.messages.append((event, x, y, text))
    }
}

// Hold the response until the test supplies a destination. No sheet or
// application error dialog is presented, including on a failed write.
@MainActor private final class FrameDestination: FrameSavePanel {
    var allowedContentTypes: [UTType] = []
    var nameFieldStringValue = ""
    var url: URL?
    weak var window: NSWindow?
    var completion: ((NSApplication.ModalResponse) -> Void)?

    func beginSheetModal(for window: NSWindow, completionHandler handler: @escaping (NSApplication.ModalResponse) -> Void) {
        #expect(completion == nil)
        self.window = window
        completion = handler
    }

    func respond(_ url: URL?) throws {
        let handler = try #require(completion)
        completion = nil
        self.url = url
        handler(url == nil ? .cancel : .OK)
    }
}

@MainActor struct MetalDriverTests {
    @Test func missingFragmentAndIncompletePointPassReportTheRequiredEntryPoints() throws {
        let device = try #require(MTLCreateSystemDefaultDevice())
        let pointOnly = pointerShader + "\nfragment float4 fvPointFragment() { return float4(1); }"
        for (source, reason) in [("", "Expected a fragment function called fvFragment"),
                                 (pointOnly, "Provide both fvPointVertex and fvPointFragment")] {
            do {
                _ = try MetalProgram(device: device, source: source)
                Issue.record("Accepted a partial Metal program")
            } catch WireError.invalid(let message) {
                #expect(message == reason)
            }
        }
    }

    @Test func failedTextureReplacementKeepsThePreviousImage() throws {
        let device = try #require(MTLCreateSystemDefaultDevice())
        let original = Props(texWidth: 1, texHeight: 2, pixels: Data([7, 8]))
        var inputs = MetalInputs()
        try inputs.update(device: device, from: nil, to: original)
        let texture = try #require(inputs.texture)
        let next = Props(texWidth: 2, texHeight: 1, pixels: Data([9, 10]))
        do {
            try inputs.update(device: device, from: original, to: next) { _, descriptor in
                #expect(descriptor.width == 2 && descriptor.height == 1)
                #expect(descriptor.usage == .shaderRead && descriptor.pixelFormat == .r8Unorm)
                return nil
            }
            Issue.record("Expected a texture allocation error")
        } catch WireError.invalid(let message) {
            #expect(message == "Metal texture allocation failed")
        }
        #expect(inputs.texture === texture)
        try inputs.update(device: device, from: original, to: next)
        #expect(inputs.texture !== texture)
        #expect(inputs.texture?.width == 2)
    }

    @Test func missingDeviceReportsAnErrorWithoutAcceptingInput() {
        let events = MetalEvents()
        let driver = MetalSurface.Driver()
        let canvas = ForeignViewsNative.Canvas(frame: .zero, device: nil)
        driver.update(canvas, Props(shader: pointerShader), events.element)
        #expect(canvas.input == nil)
        #expect(events.messages.map(\.event) == [.error])
        #expect(events.messages.first?.text == "Metal is unavailable on this Mac.")
    }

    @Test func pausedCanvasReceivesMouseEventsAndKeepsTheLastGoodFrameOnEdits() throws {
        let events = MetalEvents()
        var props = Props(shader: pointerShader, uniforms: [0.25], paused: true, wantsDrag: true, wantsDragEnd: true)
        let scene = MountedSurface(MetalSurface(element: events.element, props: props))
        defer { scene.close() }
        let canvas = try #require(scene.find(ForeignViewsNative.Canvas.self))
        let driver = try #require(canvas.delegate as? MetalSurface.Driver)
        #expect(!canvas.mouseDownCanMoveWindow && canvas.isPaused)
        #expect(events.messages.last?.text == "")
        events.messages.removeAll()
        func mouse(_ type: NSEvent.EventType, x: CGFloat, y: CGFloat) throws -> NSEvent {
            let point = CGPoint(x: x * canvas.bounds.width, y: (canvas.isFlipped ? y : 1 - y) * canvas.bounds.height)
            return try #require(NSEvent.mouseEvent(with: type, location: canvas.convert(point, to: nil),
                modifierFlags: [], timestamp: 0, windowNumber: scene.window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1))
        }
        canvas.needsDisplay = false
        canvas.mouseDown(with: try mouse(.leftMouseDown, x: 0.25, y: 0.5))
        canvas.mouseDragged(with: try mouse(.leftMouseDragged, x: 0.5, y: 0.75))
        canvas.mouseUp(with: try mouse(.leftMouseUp, x: 1, y: 0))
        #expect(canvas.needsDisplay)
        #expect(events.messages.map(\.event) == [.dragStart, .drag, .dragEnd])
        #expect(events.messages.map(\.x) == [0.25, 0.5, 1])
        #expect(events.messages.map(\.y) == [0.5, 0.75, 0])
        #if DEBUG
        let size = CGSize(width: 8, height: 4)
        func pixel() throws -> [UInt8] {
            let image = try driver.preview(size: size)
            let bytes = try #require(image.dataProvider?.data) as Data
            return Array(bytes.prefix(4))
        }
        let original = try pixel()
        #expect(original == [64, 0, 255, 255]) // BGRA
        #endif
        props.shader = nil
        driver.update(canvas, props, events.element)
        #expect(events.messages.last?.event == .error)
        #expect(events.messages.last?.text.contains("fvFragment") == true)
        #if DEBUG
        #expect(try pixel() == original)
        #endif
        props.shader = pointerShader
        props.uniforms = [0.75]
        props.texWidth = 2
        props.texHeight = 2
        props.pixels = Data([0])
        driver.update(canvas, props, events.element)
        #expect(events.messages.last?.text.contains("R8 dimensions") == true)
        #if DEBUG
        #expect(try pixel() == original)
        #endif
        props.pixels = Data([0, 1, 2, 3])
        driver.update(canvas, props, events.element)
        #expect(events.messages.last?.text == "")
        #if DEBUG
        #expect(try pixel() == [191, 0, 255, 255])
        #endif
        MetalSurface.dismantleNSView(canvas, coordinator: driver)
        #expect(canvas.delegate == nil && canvas.input == nil && canvas.isPaused)
    }

    #if DEBUG
    @Test func failedPreviewLeavesTheLiveProgramUsable() throws {
        let driver = MetalSurface.Driver()
        let canvas = driver.makeCanvas()
        let events = MetalEvents()
        driver.update(canvas, Props(shader: pointerShader, paused: true), events.element)
        let size = CGSize(width: 7, height: 8)
        do {
            _ = try driver.preview(size: size, makeEncoder: { _, pass in
                #expect(pass.colorAttachments[0].texture?.width == 7)
                return nil
            })
            Issue.record("Missing encoder was accepted")
        } catch WireError.invalid(let message) {
            #expect(message == "Metal encoder")
        }
        do {
            _ = try driver.preview(size: size, readback: { texture, _ in
                #expect(texture.height == 8)
                return nil
            })
            Issue.record("Missing readback was accepted")
        } catch WireError.invalid(let message) {
            #expect(message == "Metal readback")
        }
        let preview = try driver.preview(size: size)
        #expect(preview.width == 7 && preview.height == 8)
        #expect(events.messages.map(\.text) == [""])
    }
    #endif

    @Test func oneCaptureRequestWritesOneDecodedFrameAndReportsItsName() throws {
        let events = MetalEvents()
        var props = Props(shader: pointerShader, uniforms: [1], paused: true, capture: 1)
        let scene = MountedSurface(MetalSurface(element: events.element, props: props))
        defer { scene.close() }
        scene.window.title = "Orbit"
        let canvas = try #require(scene.find(ForeignViewsNative.Canvas.self))
        let driver = try #require(canvas.delegate as? MetalSurface.Driver)
        let destination = FrameDestination()
        driver.exporter.makePanel = { destination }
        driver.exporter.presentError = { error in Issue.record("Unexpected save error \(error)"); return false }
        driver.draw(in: canvas)
        #expect(destination.completion == nil)
        props.capture = 2
        scene.update(MetalSurface(element: events.element, props: props))
        driver.draw(in: canvas)
        #expect(destination.window === scene.window)
        #expect(destination.allowedContentTypes == [.png])
        #expect(destination.nameFieldStringValue == "Orbit.png")
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".png")
        defer { try? FileManager.default.removeItem(at: file) }
        try destination.respond(file)
        #expect(events.messages.last?.event == .capture)
        #expect(events.messages.last?.text == file.lastPathComponent)
        let bitmap = try #require(NSBitmapImageRep(data: try Data(contentsOf: file)))
        #expect(bitmap.pixelsWide == Int(canvas.drawableSize.width))
        #expect(bitmap.pixelsHigh == Int(canvas.drawableSize.height))
        let pixel = try #require(bitmap.colorAt(x: 0, y: 0)?.usingColorSpace(.sRGB))
        #expect(pixel.blueComponent > pixel.redComponent && pixel.blueComponent > pixel.greenComponent)
        driver.draw(in: canvas)
        #expect(destination.completion == nil)
        props.capture = nil
        scene.update(MetalSurface(element: events.element, props: props))
        driver.draw(in: canvas)
        #expect(destination.completion == nil)
        #expect(events.messages.filter { $0.event == .capture }.count == 1)
    }

    @Test func cancellationSkipsEncodingAndFailuresNeverSignalSuccess() throws {
        let scene = MountedSurface(Color.clear)
        defer { scene.close() }
        let destination = FrameDestination()
        var errors: [Error] = []
        let export = FrameExport(makePanel: { destination }, presentError: { errors.append($0); return true })
        let events = MetalEvents()
        let missing = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString).appendingPathComponent("capture.png")
        var attempts = 0
        export.save(in: scene.window, element: events.element) { attempts += 1; return Data() }
        try destination.respond(nil)
        #expect(attempts == 0 && events.messages.isEmpty)
        export.save(in: scene.window, element: events.element) { attempts += 1; return nil }
        try destination.respond(missing)
        #expect(attempts == 1 && errors.isEmpty)
        #expect(events.messages.map(\.text) == ["PNG encoding failed"])
        export.save(in: scene.window, element: events.element) { attempts += 1; return Data([1]) }
        try destination.respond(missing)
        #expect(attempts == 2 && errors.count == 1)
        #expect(events.messages.map(\.event) == [.error])
        #expect(!FileManager.default.fileExists(atPath: missing.path))
    }

    @Test func runningIndicatorMeasuresFramesAndResetReturnsToPausedZero() async throws {
        let events = MetalEvents()
        var props = Props(shader: pointerShader, paused: false, fps: 12, indicator: true)
        let scene = MountedSurface(MetalSurface(element: events.element, props: props))
        defer { scene.close() }
        let canvas = try #require(scene.find(ForeignViewsNative.Canvas.self))
        let driver = try #require(canvas.delegate as? MetalSurface.Driver)
        #expect(canvas.preferredFramesPerSecond == 12 && !canvas.isPaused)
        // Hidden views may receive no automatic ticks. Supply draws across
        // the same one-second interval used by the running indicator.
        driver.draw(in: canvas)
        try await Task.sleep(for: .milliseconds(1050))
        driver.draw(in: canvas)
        let sample = try #require(events.messages.first { $0.event == .stats })
        #expect(sample.x > 0 && sample.y > 0)
        props.paused = true
        props.reset = 1
        scene.update(MetalSurface(element: events.element, props: props))
        #expect(canvas.isPaused && canvas.enableSetNeedsDisplay)
        let stopped = try #require(events.messages.last)
        #expect(stopped.event == .stats && stopped.x == 0 && stopped.y == 0)
    }
}
