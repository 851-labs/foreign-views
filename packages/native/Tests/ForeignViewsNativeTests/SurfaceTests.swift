import Foundation
import MetalKit
import Testing
@testable import ForeignViewsNative

// Render the application's actual shader, vertex prelude and buffers into a
// private texture. No window, screen recording or developer GPU tools needed.
private struct Scene: Decodable {
    let name: String
    let file: String
    let width: Int
    let height: Int
    let time: Float
    let values: [Float]
    let particles: [Float]?
    let texture: String?
    let texWidth: Int?
    let texHeight: Int?
}

@MainActor
private func render(_ scene: Scene, output: URL) throws {
    let device = try #require(MTLCreateSystemDefaultDevice())
    let queue = try #require(device.makeCommandQueue())
    let source = try String(contentsOfFile: scene.file, encoding: .utf8)
    let program = try MetalProgram(device: device, source: source)
    let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm,
        width: scene.width, height: scene.height, mipmapped: false)
    desc.usage = [.renderTarget]
    desc.storageMode = .private
    let texture = try #require(device.makeTexture(descriptor: desc))
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = texture
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].storeAction = .store
    var frame: [Float] = [Float(scene.width), Float(scene.height), scene.time, 1/60, 0.5, 0.5, 1, Float(scene.values.count)]
    frame += [Float](repeating: 0, count: 16)
    setParameters(&frame, values: scene.values)
    let pixels = try scene.texture.map { try Data(contentsOf: URL(fileURLWithPath: $0)) }
    let props = Props(uniforms: scene.values, texWidth: scene.texWidth, texHeight: scene.texHeight,
                      pixels: pixels, particles: scene.particles)
    var inputs = MetalInputs()
    try inputs.update(device: device, from: nil, to: props)
    var samples: [Double] = []
    for i in 0..<8 {
        let command = try #require(queue.makeCommandBuffer())
        let enc = try #require(command.makeRenderCommandEncoder(descriptor: pass))
        program.encode(enc, frame: frame, inputs: inputs)
        enc.endEncoding()
        let result = i == 7 ? Readback(texture, command) : nil
        command.commit()
        command.waitUntilCompleted()
        try #require(command.status == .completed, "Metal command failed")
        if i > 0 && i < 7 {
            samples.append((command.gpuEndTime - command.gpuStartTime) * 1000)
        }
        if i == 7 {
            let png = try #require(result?.png())
            #expect(png.count > 4000)
            try png.write(to: output.appendingPathComponent(scene.name + ".png"))
        }
    }
    print("\(scene.name) \(scene.width)×\(scene.height) GPU \(String(format: "%.3f", samples.sorted()[3])) ms")
}

@Test @MainActor
func demoFrames() throws {
    // Test sources live in packages/native/Tests/<target>.
    let root = URL(filePath: #filePath).deletingLastPathComponent()
        .appending(path: "../../../..", directoryHint: .isDirectory).standardizedFileURL
    let output = ProcessInfo.processInfo.environment["FV_NATIVE_FRAMES_DIR"].map { URL(filePath: $0) }
        ?? root.appendingPathComponent(".build/frames")
    let json = output.appendingPathComponent("manifest.json")
    guard FileManager.default.fileExists(atPath: json.path) else {
        print("Run bun tools/check/scenes.ts before swift test to include demo frames.")
        return
    }
    let scenes = try JSONDecoder().decode([Scene].self, from: Data(contentsOf: json))
    try #require(!scenes.isEmpty)
    for scene in scenes { try render(scene, output: output) }
}
