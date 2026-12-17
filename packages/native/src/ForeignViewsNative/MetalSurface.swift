#if !FV_OMIT_METAL
import SwiftUI
import MetalKit
import QuartzCore
import UniformTypeIdentifiers

// The host supplies a full-screen triangle and a small, stable frame ABI.
// A drag updates this frame locally, even when the animation clock is paused.
let metalPrelude = """
#include <metal_stdlib>
using namespace metal;
struct FVVertex { float4 position [[position]]; float2 uv; };
struct FVFrame {
    float2 size;
    float time, delta;
    float2 pointer;
    float frame, count;
    float params[16];
};
vertex FVVertex fvVertex(uint i [[vertex_id]]) {
    float2 pos = float2(i == 1 ? 3.0 : -1.0, i == 2 ? 3.0 : -1.0);
    return {float4(pos, 0, 1), pos * float2(0.5, -0.5) + 0.5};
}
#line 1 "ForeignViews.metal"

"""

/// Only the view owns transient input. The shader reads it from frame buffer 0
/// on every draw, without replacing the application's uniform or point buffers.
struct MetalInteraction {
    enum Phase { case down, move, up }
    private var pointer = SIMD2<Float>(repeating: 0.5)
    private var tracking = false
    private var wantsDrag = false
    private var wantsDragEnd = false
    private var sentStart = false
    private var orbitOffset: Int?
    private var home = SIMD2<Float>.zero
    private var angles = SIMD2<Float>.zero

    static func normalized(_ point: CGPoint, in bounds: CGRect, flipped: Bool) -> SIMD2<Float>? {
        guard bounds.width > 0, bounds.height > 0 else { return nil }
        let x = (point.x - bounds.minX) / bounds.width
        let y = (point.y - bounds.minY) / bounds.height
        return SIMD2(Float(min(1, max(0, x))), Float(min(1, max(0, flipped ? y : 1-y))))
    }

    mutating func update(from old: Props?, to next: Props) {
        let reset = old == nil || old?.reset != next.reset || old?.interactionReset != next.interactionReset
        if reset {
            pointer = .init(repeating: 0.5)
            tracking = false
        }
        wantsDrag = next.wantsDrag == true
        wantsDragEnd = next.wantsDragEnd == true
        if !wantsDrag { sentStart = false }

        guard let i = next.orbitOffset, (0...14).contains(i),
              let values = next.uniforms, values.count >= i + 2 else {
            orbitOffset = nil
            return
        }
        // A zoom, selection or palette edit must not undo the last native drag.
        let seed = SIMD2(values[i], values[i+1])
        if reset || orbitOffset != i || home != seed { angles = seed }
        home = seed
        orbitOffset = i
    }

    mutating func track(_ phase: Phase, at point: SIMD2<Float>) -> EventID? {
        if phase == .down {
            tracking = true
            sentStart = false
        } else {
            guard tracking else { return nil }
            if orbitOffset != nil {
                let delta = point - pointer
                let tau = 2 * Float.pi
                angles.x = (angles.x - delta.x * tau).truncatingRemainder(dividingBy: tau)
                angles.y = min(.pi/2, max(-.pi/2, angles.y + delta.y * .pi))
            }
        }
        pointer = point
        if phase == .up {
            tracking = false
            return wantsDragEnd ? .dragEnd : nil
        }
        guard wantsDrag else { return nil }
        defer { sentStart = true }
        return sentStart ? .drag : .dragStart
    }

    func write(to frame: inout [Float]) {
        frame[4] = pointer.x
        frame[5] = pointer.y
        if let i = orbitOffset {
            frame[8+i] = angles.x
            frame[9+i] = angles.y
        }
    }
}

@MainActor
final class Canvas: MTKView {
    var input: ((MetalInteraction.Phase, SIMD2<Float>) -> Void)?
    override var mouseDownCanMoveWindow: Bool { false }
    override func mouseDown(with event: NSEvent) { track(.down, event) }
    override func mouseDragged(with event: NSEvent) { track(.move, event) }
    override func mouseUp(with event: NSEvent) { track(.up, event) }
    private func track(_ phase: MetalInteraction.Phase, _ event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        guard let point = MetalInteraction.normalized(p, in: bounds, flipped: isFlipped) else { return }
        input?(phase, point)
    }
}

struct MetalSurface: NSViewRepresentable {
    let element: Element
    let props: Props

    @MainActor final class Driver: NSObject, MTKViewDelegate {
        weak var element: Element?
        private var previous: Props?
        private var program: MetalProgram?
        private var queue: MTLCommandQueue?
        private var inputs = MetalInputs()
        private var interaction = MetalInteraction()
        private var frame = [Float](repeating: 0, count: 24)
        private var wantsCapture = false
        lazy var exporter = FrameExport()
        private var lastTime = CACurrentMediaTime()
        private var sampleStart = CACurrentMediaTime()
        private var draws = 0
        private var initialized = false

        func makeCanvas() -> Canvas {
            let view = Canvas(frame: .zero, device: MTLCreateSystemDefaultDevice())
            view.colorPixelFormat = .bgra8Unorm
            view.framebufferOnly = false
            view.delegate = self
            return view
        }

        func update(_ view: Canvas, _ p: Props, _ element: Element) {
            self.element = element
            guard let device = view.device else {
                element.emit(.error, text: "Metal is unavailable on this Mac.")
                return
            }
            let old = previous
            guard old != p else { return }
            if !initialized {
                initialized = true
                queue = device.makeCommandQueue()
                view.input = { [weak self, weak view] phase, point in
                    guard let self else { return }
                    let event = self.interaction.track(phase, at: point)
                    if view?.isPaused == true { view?.needsDisplay = true }
                    if let event { self.element?.emit(event, Double(point.x), Double(point.y)) }
                }
            }
            if old?.shader != p.shader {
                do {
                    program = try MetalProgram(device: device, source: p.shader ?? "")
                    element.emit(.error, text: "")
                } catch {
                    // During live edits keep displaying the last working shader.
                    let message = String(describing: error)
                    print(message)
                    element.emit(.error, text: message)
                }
            }
            do {
                var next = inputs
                try next.update(device: device, from: old, to: p)
                inputs = next
                setParameters(&frame, values: p.uniforms ?? [])
            } catch {
                element.emit(.error, text: String(describing: error))
                return
            }
            interaction.update(from: old, to: p)
            if old?.reset != p.reset { frame[2] = 0; frame[6] = 0 }
            if old != nil, old?.capture != p.capture, (p.capture ?? 0) > 0 { wantsCapture = true }
            if old == nil || old?.paused != p.paused || old?.reset != p.reset || old?.indicator != p.indicator {
                lastTime = CACurrentMediaTime(); sampleStart = lastTime; draws = 0
                if p.paused == true, p.indicator == true { element.emit(.stats, 0, Double(frame[2])) }
            }
            previous = p
            view.preferredFramesPerSecond = min(120, max(1, p.fps ?? 60))
            view.isPaused = p.paused == true
            view.enableSetNeedsDisplay = view.isPaused
            if view.isPaused { view.needsDisplay = true }
        }

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
            if view.isPaused { view.needsDisplay = true }
        }
        #if DEBUG
        // Render a copy of the current frame. A preview must not consume a
        // drawable, advance the animation or trigger the app's export action.
        func preview(size: CGSize,
                     makeEncoder: (MTLCommandBuffer, MTLRenderPassDescriptor) -> MTLRenderCommandEncoder? = {
                         $0.makeRenderCommandEncoder(descriptor: $1)
                     },
                     readback: (MTLTexture, MTLCommandBuffer) -> Readback? = Readback.init) throws -> CGImage {
            guard let program, let queue, size.width > 0, size.height > 0,
                  size.width <= 16384, size.height <= 16384 else { throw WireError.invalid("Metal preview") }
            let width = max(1, Int(size.width.rounded())), height = max(1, Int(size.height.rounded()))
            let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: width,
                                                                     height: height, mipmapped: false)
            descriptor.storageMode = .private
            descriptor.usage = .renderTarget
            let pass = MTLRenderPassDescriptor()
            guard let texture = queue.device.makeTexture(descriptor: descriptor),
                  let command = queue.makeCommandBuffer() else { throw WireError.invalid("Metal target") }
            pass.colorAttachments[0].texture = texture
            pass.colorAttachments[0].loadAction = .clear
            pass.colorAttachments[0].storeAction = .store
            guard let encoder = makeEncoder(command, pass) else {
                throw WireError.invalid("Metal encoder")
            }
            var copy = frame
            copy[0] = Float(width)
            copy[1] = Float(height)
            interaction.write(to: &copy)
            program.encode(encoder, frame: copy, inputs: inputs)
            encoder.endEncoding()
            let pixels = readback(texture, command)
            command.commit()
            command.waitUntilCompleted()
            guard command.status == .completed, let image = pixels?.image() else {
                throw WireError.invalid("Metal readback")
            }
            return image
        }
        #endif
        func draw(in view: MTKView) {
            guard let p = previous, let program,
                  let drawable = view.currentDrawable, let pass = view.currentRenderPassDescriptor,
                  let command = queue?.makeCommandBuffer(), let enc = command.makeRenderCommandEncoder(descriptor: pass)
            else { return }
            let now = CACurrentMediaTime()
            let delta = p.paused == true ? 0 : min(0.1, now - lastTime) * (p.speed ?? 1)
            lastTime = now
            frame[0] = Float(drawable.texture.width); frame[1] = Float(drawable.texture.height)
            frame[2] += Float(delta); frame[3] = Float(delta)
            if p.paused != true { frame[6] += 1 }
            interaction.write(to: &frame)
            program.encode(enc, frame: frame, inputs: inputs)
            enc.endEncoding()
            let capture = wantsCapture ? Readback(drawable.texture, command) : nil
            wantsCapture = false
            command.present(drawable)
            command.commit()
            if let capture {
                command.waitUntilCompleted()
                if let window = view.window {
                    exporter.save(in: window, element: element, png: capture.png)
                }
            }
            guard p.indicator == true, p.paused != true else { return }
            draws += 1
            if now - sampleStart >= 1 {
                element?.emit(.stats, Double(draws) / (now - sampleStart), Double(frame[2]))
                sampleStart = now; draws = 0
            }
        }
    }

    func makeCoordinator() -> Driver { Driver() }
    func makeNSView(context: Context) -> Canvas { context.coordinator.makeCanvas() }
    func updateNSView(_ view: Canvas, context: Context) {
        context.coordinator.update(view, props, element)
    }
    static func dismantleNSView(_ view: Canvas, coordinator: Driver) {
        view.isPaused = true
        view.delegate = nil
        view.input = nil
    }
}

// Read back a GPU frame only on an explicit export. The saved image contains
// the Metal surface, without any overlaid SwiftUI controls.
struct Readback {
    let width: Int, height: Int, rowBytes: Int
    let buffer: MTLBuffer
    init?(_ texture: MTLTexture, _ command: MTLCommandBuffer) {
        width = texture.width; height = texture.height
        rowBytes = (width * 4 + 255) & ~255
        guard let destination = texture.device.makeBuffer(length: rowBytes * height, options: .storageModeShared),
              let blit = command.makeBlitCommandEncoder() else { return nil }
        buffer = destination
        blit.copy(from: texture, sourceSlice: 0, sourceLevel: 0, sourceOrigin: MTLOrigin(),
                  sourceSize: MTLSize(width: width, height: height, depth: 1),
                  to: destination, destinationOffset: 0, destinationBytesPerRow: rowBytes,
                  destinationBytesPerImage: rowBytes * height)
        blit.endEncoding()
    }

    func image() -> CGImage? {
        let format = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        // A composited preview can outlive this command's Metal buffer.
        let data = Data(bytes: buffer.contents(), count: rowBytes * height)
        guard let provider = CGDataProvider(data: data as CFData) else { return nil }
        return CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32,
                       bytesPerRow: rowBytes, space: CGColorSpaceCreateDeviceRGB(),
                       bitmapInfo: CGBitmapInfo(rawValue: format), provider: provider,
                       decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    }

    func png() -> Data? {
        guard let image = image() else { return nil }
        return NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])
    }
}

@MainActor protocol FrameSavePanel: AnyObject {
    var allowedContentTypes: [UTType] { get set }
    var nameFieldStringValue: String { get set }
    var url: URL? { get }
    func beginSheetModal(for window: NSWindow, completionHandler handler: @escaping (NSApplication.ModalResponse) -> Void)
}
extension NSSavePanel: FrameSavePanel {}

// Defer encoding until a destination is chosen. A cancelled sheet should
// release the captured frame without ever creating a PNG.
@MainActor struct FrameExport {
    var makePanel: @MainActor () -> any FrameSavePanel = NSSavePanel.init
    var presentError: @MainActor (Error) -> Bool = NSApplication.shared.presentError(_:)

    func save(in window: NSWindow, element: Element?, png: @escaping () -> Data?) {
        guard window.attachedSheet == nil else { return }
        let panel = makePanel()
        panel.allowedContentTypes = [.png]
        panel.nameFieldStringValue = window.title + ".png"
        panel.beginSheetModal(for: window) { [weak element] result in
            guard result == .OK, let url = panel.url else { return }
            guard let image = png() else { element?.emit(.error, text: "PNG encoding failed"); return }
            do {
                try image.write(to: url, options: .atomic)
                element?.emit(.capture, text: url.lastPathComponent)
            } catch { _ = presentError(error) }
        }
    }
}
#endif
