import CoreMedia
import CoreVideo
import ScreenCaptureKit

/// The capture never leaves this callback. Pass a timestamp and a few measurements
/// to the UI thread. Ignore audio, idle notices and incomplete sample buffers.
struct WindowSample: Sendable {
    let time: UInt64
    let selection: Int
    let ink: Int
    let signature: UInt64
}

final class WindowFrames: NSObject, SCStreamOutput {
    private let deliver: @MainActor @Sendable (WindowSample) -> Void
    init(_ deliver: @escaping @MainActor @Sendable (WindowSample) -> Void) {
        self.deliver = deliver
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, sample.isValid,
              let meta = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false)
                as? [[SCStreamFrameInfo: Any]], let first = meta.first,
              let status = first[.status] as? Int,
              status == SCFrameStatus.complete.rawValue || status == SCFrameStatus.started.rawValue,
              let time = first[.displayTime] as? UInt64, time > 0,
              let image = sample.imageBuffer,
              CVPixelBufferGetPixelFormatType(image) == kCVPixelFormatType_32BGRA,
              CVPixelBufferLockBaseAddress(image, .readOnly) == kCVReturnSuccess else { return }
        defer { CVPixelBufferUnlockBaseAddress(image, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(image) else { return }
        let w = CVPixelBufferGetWidth(image), h = CVPixelBufferGetHeight(image)
        let bytes = base.assumingMemoryBound(to: UInt8.self), row = CVPixelBufferGetBytesPerRow(image)
        guard w >= 400 && h >= 535 && row >= w * 4 else { return }

        // Use the solid blue region below the two text baselines. Require a
        // majority of the samples so an unread dot or traffic light cannot pass.
        func offset(_ x: Int, _ y: Int) -> Int { ((y + 64) * h / 535) * row + (x * w / 400) * 4 }
        var selected = -1
        for i in 0..<5 {
            var blue = 0
            for x in [24, 88, 165, 248, 316, 368] {
                let p = offset(x, i * 80 + 57)
                if bytes[p] > 190 && bytes[p + 1] > 85 && bytes[p + 2] < 100 && bytes[p + 3] > 240 { blue += 1 }
            }
            if blue >= 5 { selected = i; break }
        }
        var ink = 0
        for y in 9...36 {
            for x in stride(from: 40, through: 214, by: 2) {
                let p = offset(x, y)
                if bytes[p] > 185 && bytes[p + 1] > 185 && bytes[p + 2] > 185 { ink += 1 }
            }
        }
        // Only include the message area. Exclude the scrollbar, window
        // controls, rounded corners and the benchmark status field.
        var hash: UInt64 = 14695981039346656037
        for y in stride(from: 64, through: 440, by: 3) {
            for x in stride(from: 42, through: 350, by: 5) {
                hash = (hash ^ UInt64(bytes[offset(x, y) + 1])) &* 1099511628211
            }
        }
        let result = WindowSample(time: time, selection: selected, ink: ink, signature: hash)
        DispatchQueue.main.async { [deliver] in deliver(result) }
    }
}
