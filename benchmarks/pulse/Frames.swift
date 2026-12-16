import AppKit
import CoreMedia
import CoreVideo
import ScreenCaptureKit
import os

struct Pattern: Equatable, Sendable, Encodable {
    var rows = [0x1111, 0x44c4, 0x5555, 0x9a32]
    func active(_ index: Int) -> Bool {
        rows[index / 16] & (1 << (index % 16)) != 0
    }
    mutating func shift() { rows = rows.map { (($0 << 1) & 0xffff) | ($0 >> 15) } }
}

// The callback reduces a frame to 64 pad levels, the step and a slider
// position. A pad's range runs from 0 (dark) to 255 (its track color).
// Sample away from icons, text, animated borders and rounded corners.
struct LightFrame: Sendable {
    let time: UInt64
    let step: Int
    let tempo120: Bool
    let levels: [UInt8]

    func matches(_ expected: Pattern) -> Bool {
        for n in levels.indices {
            if expected.active(n) ? levels[n] < 235 : levels[n] > 20 { return false }
        }
        return true
    }

    func moving(from old: Pattern, to next: Pattern) -> Bool {
        for n in levels.indices {
            let on = next.active(n)
            if old.active(n) == on {
                if on ? levels[n] < 235 : levels[n] > 20 { return false }
            } else if on ? levels[n] < 10 : levels[n] > 245 { return false }
        }
        return true
    }

    private static let offsets = [-7,7]
    private static let palette = [(255,131,111), (254,201,109), (99,222,187), (175,155,253)]
    private static let columns: [Double] = (0..<16).map { (j: Int) -> Double in
        let beat = 152.25 + Double(j / 4) * 169.5
        return beat + Double(j % 4) * 40.25
    }

    init?(_ buffer: CVPixelBuffer, time: UInt64) {
        guard CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA,
              CVPixelBufferLockBaseAddress(buffer,.readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(buffer,.readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
        let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer)
        let stride = CVPixelBufferGetBytesPerRow(buffer)
        let s = w / 826
        guard s > 0, w == 826*s, h == 446*s, stride >= 4*w else { return nil }
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        func white(_ x: Int, _ y: Int) -> Bool {
            let k = y * s * stride + 4 * x
            return bytes[k] > 210 && bytes[k+1] > 210 && bytes[k+2] > 210 && bytes[k+3] > 245
        }
        var cursor = -1
        var readings: [UInt8] = []
        readings.reserveCapacity(64)
        for row in 0..<4 {
            let (r,g,b) = Self.palette[row]
            let dr = r - 44, dg = g - 46, db = b - 52
            let denominator = 4 * (dr*dr + dg*dg + db*db)
            for (j,position) in Self.columns.enumerated() {
                let x = Int((position * Double(s)).rounded())
                if row == 0, white(x, 121) {
                    if cursor != -1 { return nil }
                    cursor = j
                }
                var sum = 0
                for dy in Self.offsets {
                    for dx in Self.offsets {
                        let k = (172 + 54*row + dy) * s * stride + (x + dx*s) * 4
                        guard bytes[k+3] >= 245 else { return nil }
                        sum += (Int(bytes[k+2]) - 44)*dr + (Int(bytes[k+1]) - 46)*dg + (Int(bytes[k]) - 52)*db
                    }
                }
                readings.append(UInt8(clamping: (sum * 255 + denominator/2) / denominator))
            }
        }
        guard cursor != -1 else { return nil }
        self.time = time
        step = cursor
        levels = readings
        tempo120 = white(527*s, 71) && !white(505*s, 71)
    }
}

final class Frames: NSObject, SCStreamOutput {
    private struct Journal: Sendable {
        var values: [LightFrame] = []
        var incomplete = 0
        var rejected = 0
    }
    private let storage = OSAllocatedUnfairLock(initialState: Journal())
    var last: LightFrame? { storage.withLock { $0.values.last } }
    var count: Int { storage.withLock { $0.values.count } }
    var incomplete: Int { storage.withLock { $0.incomplete } }
    var rejected: Int { storage.withLock { $0.rejected } }
    func since(_ index: Int, _ start: UInt64) -> [LightFrame] {
        storage.withLock { $0.values[index...].filter { $0.time >= start } }
    }

    @MainActor func start(_ window: NSWindow, _ hz: Int) async throws -> SCStream {
        let content = try await SCShareableContent.currentProcess
        guard let source = content.windows.first(where: { $0.windowID == window.windowNumber }) else {
            fail("Missing current-process Pulse window")
        }
        let config = SCStreamConfiguration()
        config.width = Int(window.frame.width * window.backingScaleFactor)
        config.height = Int(window.frame.height * window.backingScaleFactor)
        config.minimumFrameInterval = CMTime(value: 1, timescale: CMTimeScale(hz))
        config.queueDepth = 5
        config.capturesAudio = false
        config.captureMicrophone = false
        config.showsCursor = false
        config.ignoreShadowsSingleWindow = true
        config.pixelFormat = kCVPixelFormatType_32BGRA
        config.colorSpaceName = CGColorSpace.sRGB
        let stream = SCStream(filter: SCContentFilter(desktopIndependentWindow: source),
                              configuration: config, delegate: nil)
        try stream.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "Pulse colors"))
        try await stream.startCapture()
        return stream
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, sample.isValid,
              let entries = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false)
                as? [[SCStreamFrameInfo: Any]], let meta = entries.first,
              let state = meta[.status] as? Int, state != SCFrameStatus.idle.rawValue else { return }
        guard state == SCFrameStatus.complete.rawValue || state == SCFrameStatus.started.rawValue,
              let time = meta[.displayTime] as? UInt64, time > 0, let buffer = sample.imageBuffer else {
            storage.withLock { $0.incomplete += 1 }
            return
        }
        guard let frame = LightFrame(buffer, time: time) else {
            storage.withLock { $0.rejected += 1 }
            return
        }
        storage.withLock {
            if let last = $0.values.last, time <= last.time { $0.rejected += 1 }
            else { $0.values.append(frame) }
        }
    }
}
