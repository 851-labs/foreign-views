import SwiftUI
import MetalKit
import QuartzCore

// The host supplies a full-screen triangle and a small, stable frame ABI.
// Shader source, application parameters and all interaction live in TSX.
let metalPrelude = """
#include <metal_stdlib>
using namespace metal;
struct GWVertex { float4 position [[position]]; float2 uv; };
struct GWFrame {
    float2 size;
    float time, delta;
    float2 pointer;
    float frame, count;
    float params[16];
};
vertex GWVertex gwVertex(uint i [[vertex_id]]) {
    float2 pos = float2(i == 1 ? 3.0 : -1.0, i == 2 ? 3.0 : -1.0);
    return {float4(pos, 0, 1), pos * float2(0.5, -0.5) + 0.5};
}
#line 1 "Glasswave.metal"

"""

@MainActor
final class Canvas: MTKView {
    var input: ((Float, Float, Bool) -> Void)?
    override var mouseDownCanMoveWindow: Bool { false }
    override func mouseDown(with event: NSEvent) { track(event) }
    override func mouseDragged(with event: NSEvent) { track(event) }
    private func track(_ event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        guard bounds.width > 0, bounds.height > 0 else { return }
        let x = Float(p.x / bounds.width)
        let y = Float(p.y / bounds.height)
        input?(min(1,max(0,x)), min(1,max(0,isFlipped ? y : 1-y)), event.type == .leftMouseDown)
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
        private var frame = [Float](repeating: 0, count: 24)
        private var wantsCapture = false
        private var lastTime = CACurrentMediaTime()
        private var sampleStart = CACurrentMediaTime()
        private var draws = 0
        private var initialized = false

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
                frame[4] = 0.5
                frame[5] = 0.5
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
            if old?.reset != p.reset { frame[2] = 0; frame[6] = 0 }
            if old != nil, old?.capture != p.capture, (p.capture ?? 0) > 0 { wantsCapture = true }
            if old?.paused != p.paused {
                lastTime = CACurrentMediaTime(); sampleStart = lastTime; draws = 0
                if p.paused == true, p.indicator == true { element.emit(.stats, 0, Double(frame[2])) }
            }
            previous = p
            view.preferredFramesPerSecond = min(120, max(1, p.fps ?? 60))
            view.isPaused = p.paused == true
            view.enableSetNeedsDisplay = view.isPaused
            if view.isPaused { view.needsDisplay = true }
            view.input = { [weak self, weak view] x, y, start in
                guard let self else { return }
                self.frame[4] = x; self.frame[5] = y
                self.element?.emit(start ? .dragStart : .drag, Double(x), Double(y))
                if view?.isPaused == true { view?.needsDisplay = true }
            }
        }

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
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
            frame[6] += 1
            program.encode(enc, frame: frame, inputs: inputs)
            enc.endEncoding()
            let capture = wantsCapture ? Readback(drawable.texture, command) : nil
            wantsCapture = false
            command.present(drawable)
            command.commit()
            if let capture {
                command.waitUntilCompleted()
                if let window = view.window { capture.save(in: window, element: element) }
            }
            draws += 1
            if now - sampleStart >= 1 {
                if p.indicator == true { element?.emit(.stats, Double(draws) / (now - sampleStart), Double(frame[2])) }
                sampleStart = now; draws = 0
            }
        }
    }

    func makeCoordinator() -> Driver { Driver() }
    func makeNSView(context: Context) -> Canvas {
        let view = Canvas(frame: .zero, device: MTLCreateSystemDefaultDevice())
        view.colorPixelFormat = .bgra8Unorm
        view.framebufferOnly = false
        view.delegate = context.coordinator
        return view
    }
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

    func png() -> Data? {
        let format = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        guard let context = CGContext(data: buffer.contents(), width: width, height: height,
                                      bitsPerComponent: 8, bytesPerRow: rowBytes,
                                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: format),
              let image = context.makeImage() else { return nil }
        return NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])
    }

    @MainActor func save(in window: NSWindow, element: Element?) {
        guard window.attachedSheet == nil else { return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.png]
        panel.nameFieldStringValue = window.title + ".png"
        panel.beginSheetModal(for: window) { [weak element] result in
            guard result == .OK, let url = panel.url else { return }
            guard let image = self.png() else { element?.emit(.error, text: "PNG encoding failed"); return }
            do {
                try image.write(to: url, options: .atomic)
                element?.emit(.capture, text: url.lastPathComponent)
            } catch { NSApp.presentError(error) }
        }
    }
}
