#if !FV_OMIT_METAL
import Metal
import Foundation

// The same program and resources are used by MTKView and the offscreen tests.
// Use an optional point pass so a large particle set costs one draw per frame.
struct MetalProgram {
    let background: MTLRenderPipelineState
    let points: MTLRenderPipelineState?

    init(device: MTLDevice, source: String) throws {
        let library = try device.makeLibrary(source: metalPrelude + source, options: nil)
        let descriptor = MTLRenderPipelineDescriptor()
        descriptor.vertexFunction = library.makeFunction(name: "fvVertex")
        guard let fragment = library.makeFunction(name: "fvFragment") else {
            throw WireError.invalid("Expected a fragment function called fvFragment")
        }
        descriptor.fragmentFunction = fragment
        let color = descriptor.colorAttachments[0]!
        color.pixelFormat = .bgra8Unorm
        background = try device.makeRenderPipelineState(descriptor: descriptor)

        let vertex = library.makeFunction(name: "fvPointVertex")
        let sprite = library.makeFunction(name: "fvPointFragment")
        if let vertex, let sprite {
            descriptor.vertexFunction = vertex
            descriptor.fragmentFunction = sprite
            color.isBlendingEnabled = true
            color.sourceRGBBlendFactor = .sourceAlpha
            color.destinationRGBBlendFactor = .oneMinusSourceAlpha
            color.sourceAlphaBlendFactor = .one
            color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
            points = try device.makeRenderPipelineState(descriptor: descriptor)
        } else if vertex == nil && sprite == nil {
            points = nil
        } else {
            throw WireError.invalid("Provide both fvPointVertex and fvPointFragment")
        }
    }

    func encode(_ enc: MTLRenderCommandEncoder, frame: [Float], inputs: MetalInputs) {
        enc.setRenderPipelineState(background)
        frame.withUnsafeBytes { raw in
            enc.setFragmentBytes(raw.baseAddress!, length: raw.count, index: 0)
            if points != nil { enc.setVertexBytes(raw.baseAddress!, length: raw.count, index: 0) }
        }
        enc.setFragmentBuffer(inputs.uniforms, offset: 0, index: 1)
        enc.setFragmentTexture(inputs.texture, index: 0)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        if let points, let particles = inputs.particles {
            enc.setRenderPipelineState(points)
            enc.setVertexBuffer(particles, offset: 0, index: 1)
            enc.drawPrimitives(type: .point, vertexStart: 0, vertexCount: particles.length / 16)
        }
    }
}

// Treat each buffer as immutable and swap it independently, keeping previous
// storage valid for GPU commands in flight. Camera edits only touch uniforms.
struct MetalInputs {
    private(set) var uniforms: MTLBuffer?
    private(set) var particles: MTLBuffer?
    private(set) var texture: MTLTexture?

    mutating func update(device: MTLDevice, from old: Props?, to next: Props,
                         makeTexture: (MTLDevice, MTLTextureDescriptor) -> MTLTexture? = {
                             $0.makeTexture(descriptor: $1)
                         }) throws {
        func allocate(_ values: [Float]) throws -> MTLBuffer {
            let buffer = values.withUnsafeBytes { raw in
                device.makeBuffer(bytes: raw.baseAddress!, length: raw.count, options: .storageModeShared)
            }
            guard let buffer else { throw WireError.invalid("Metal buffer allocation failed") }
            return buffer
        }
        if uniforms == nil || old?.uniforms != next.uniforms {
            let values = next.uniforms ?? []
            uniforms = try allocate(values.isEmpty ? [Float](repeating: 0, count: 16) : values)
        }
        if old?.particles != next.particles {
            if let input = next.particles, !input.isEmpty { particles = try allocate(input) }
            else { particles = nil }
        }
        if old?.texWidth != next.texWidth || old?.texHeight != next.texHeight || old?.pixels != next.pixels {
            if let bytes = next.pixels, let w = next.texWidth, let h = next.texHeight {
                guard w > 0, h > 0, bytes.count == w*h else { throw WireError.invalid("R8 dimensions") }
                let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r8Unorm, width: w, height: h, mipmapped: false)
                desc.usage = .shaderRead
                guard let image = makeTexture(device, desc) else {
                    throw WireError.invalid("Metal texture allocation failed")
                }
                bytes.withUnsafeBytes { raw in
                    image.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0,
                                  withBytes: raw.baseAddress!, bytesPerRow: w)
                }
                texture = image
            } else { texture = nil }
        }
    }
}

func setParameters(_ frame: inout [Float], values: [Float]) {
    frame[7] = Float(values.count)
    for i in 0..<16 { frame[8+i] = i < values.count ? values[i] : 0 }
}
#endif
