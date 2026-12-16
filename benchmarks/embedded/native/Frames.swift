import AppKit
import CoreMedia
import CoreVideo
import ScreenCaptureKit

// Opt-in. Observe only this app's small colored panel. Only a parity bit
// and a display timestamp leave the capture callback. Never save a frame.
final class Frames: NSObject, SCStreamOutput {
    let receive: @MainActor @Sendable (Bool, UInt64) -> Void

    init(_ receive: @escaping @MainActor @Sendable (Bool, UInt64) -> Void) {
        self.receive = receive
    }

    @MainActor
    func observe(_ window: NSWindow, hz: Int) async throws -> SCStream {
        let content = try await SCShareableContent.currentProcess
        guard let item = content.windows.first(where: { $0.windowID == window.windowNumber }) else {
            throw CocoaError(.fileNoSuchFile)
        }
        let config = SCStreamConfiguration()
        config.width = Int(window.frame.width * window.backingScaleFactor)
        config.height = Int(window.frame.height * window.backingScaleFactor)
        config.capturesAudio = false
        config.captureMicrophone = false
        config.showsCursor = false
        config.ignoreShadowsSingleWindow = true
        config.colorSpaceName = CGColorSpace.sRGB
        config.pixelFormat = kCVPixelFormatType_32BGRA
        config.minimumFrameInterval = CMTime(value: 1, timescale: CMTimeScale(hz))
        config.queueDepth = 4
        let stream = SCStream(filter: SCContentFilter(desktopIndependentWindow: item), configuration: config, delegate: nil)
        try stream.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "Panel parity"))
        try await stream.startCapture()
        return stream
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, sample.isValid,
              let entries = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false)
                as? [[SCStreamFrameInfo: Any]], let meta = entries.first,
              let state = meta[.status] as? Int,
              state == SCFrameStatus.complete.rawValue || state == SCFrameStatus.started.rawValue,
              let time = meta[.displayTime] as? UInt64, time > 0,
              let image = sample.imageBuffer,
              CVPixelBufferGetPixelFormatType(image) == kCVPixelFormatType_32BGRA,
              CVPixelBufferLockBaseAddress(image, .readOnly) == kCVReturnSuccess else { return }
        defer { CVPixelBufferUnlockBaseAddress(image, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(image) else { return }
        let w = CVPixelBufferGetWidth(image), h = CVPixelBufferGetHeight(image), row = CVPixelBufferGetBytesPerRow(image)
        guard w >= 320, h >= 180, row >= w*4 else { return }
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        var score = 0
        for x in [1, 2, 8, 9] {
            for y in [4, 5, 6] {
                let start = (h*y/10)*row + (w*x/10)*4
                let b = bytes[start], r = bytes[start+2]
                guard bytes[start + 3] > 240 else { continue }
                if r > 210 && b < 75 { score += 1 }
                if b > 210 && r < 75 { score -= 1 }
            }
        }
        guard abs(score) >= 10 else { return }
        let odd = score > 0
        DispatchQueue.main.async { [receive] in receive(odd, time) }
    }
}
