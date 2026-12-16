import AppKit
import ScreenCaptureKit

// No images are retained. A sample must show an opaque white surface
// and centered black text. The runner compares the cropped binary glyph
// mask against the reference for the same native text system.
private struct Ink: Equatable, Encodable {
    let x, y, width, height, count: Int
    let hash: String

    init?(_ image: CGImage, _ scale: Int) {
        let w = image.width, h = image.height
        guard w == 1280 * scale, h == 720 * scale,
            let graphics = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
            let bytes = graphics.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
        graphics.setBlendMode(.copy)
        graphics.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        for fy in [1, 2, 5, 8, 9] {
            for fx in [1, 3, 7, 9] {
                let start = ((fy * h / 10) * w + fx * w / 10) * 4
                for n in 0...3 where bytes[start + n] < 245 { return nil }
            }
        }
        var left = w, right = 0, top = h, bottom = 0
        var dots = 0
        func marked(_ x: Int, _ y: Int) -> Bool {
            let start = (y * w + x) * 4
            return bytes[start] < 128 && bytes[start+1] < 128 && bytes[start+2] < 128 && bytes[start+3] > 245
        }
        for y in 308*scale..<412*scale {
            for x in 480*scale..<800*scale where marked(x, y) {
                if x < left { left = x }
                if x > right { right = x }
                if y < top { top = y }
                if y > bottom { bottom = y }
                dots += 1
            }
        }
        guard dots > 0 else { return nil }
        var checksum: UInt64 = 0xcbf29ce484222325
        for y in top...bottom {
            for x in left...right {
                checksum = (checksum ^ (marked(x,y) ? 1 : 0)) &* 0x100000001b3
            }
        }
        self.x = left
        self.y = top
        width = right - left + 1
        height = bottom - top + 1
        count = dots
        hash = String(checksum, radix: 16)
    }
}

private struct Sample: Encodable {
    let requestedAt, returnedAt: UInt64
    let ink: Ink?
}

private struct Result: Encodable {
    let info: WindowInfo
    var samples: [Sample] = []
    var footprintMiB: Double?
    var idle: Usage?
}

@MainActor func measure(_ window: NSWindow, _ info: WindowInfo) async throws {
    var result = Result(info: info)
    guard info.width == 1280, info.height == 720 else { fail("Wrong size \(info)") }
    if ProcessInfo.processInfo.environment["FV_BENCH_MODE"] == "memory" {
        // The memory pass never calls ScreenCaptureKit.
        try await Task.sleep(for: .milliseconds(1250))
        guard window.isVisible else { fail("Hidden window") }
        result.footprintMiB = physicalMiB()
        let start = Work()
        try await Task.sleep(for: .seconds(1))
        result.idle = Usage(since: start)
        send(result)
    }
    let config = SCStreamConfiguration()
    config.width = Int(CGFloat(info.width) * info.scale)
    config.height = Int(CGFloat(info.height) * info.scale)
    config.showsCursor = false
    config.ignoreShadowsSingleWindow = true
    config.capturesAudio = false
    config.captureMicrophone = false
    config.colorSpaceName = CGColorSpace.sRGB
    var filter: SCContentFilter?
    for _ in 0..<100 {
        let content = try await SCShareableContent.currentProcess
        if let item = content.windows.first(where: { $0.windowID == window.windowNumber }) {
            filter = SCContentFilter(desktopIndependentWindow: item)
            break
        }
        try await Task.sleep(for: .milliseconds(5))
    }
    guard let filter else { fail("No current-process window") }
    // Three consecutive requests can sample the same intermediate frame.
    // Observe past the initial animation and let the parent find the first
    // sample of the final, uninterrupted glyph mask.
    for _ in 0..<100 {
        let request = mach_absolute_time()
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        let returned = mach_absolute_time()
        guard window.isVisible, window.backingScaleFactor == info.scale else { fail("Window changed") }
        let ink = Ink(image, Int(info.scale))
        result.samples.append(Sample(requestedAt: request, returnedAt: returned, ink: ink))
        let index = result.samples.count - 3
        if Double(returned - info.keyAt) * info.tickMs >= 400, index >= 0, let ink,
           result.samples[index].ink == ink, result.samples[index+1].ink == ink {
            send(result)
        }
        try await Task.sleep(for: .milliseconds(8))
    }
    fail("No stable label")
}
