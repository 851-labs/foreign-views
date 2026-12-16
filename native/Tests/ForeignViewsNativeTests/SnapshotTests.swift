#if DEBUG
import AppKit
import Testing
@testable import ForeignViewsNative

@Test func windowFrameCoverage() throws {
    let canvas = try #require(CGContext(
        data: nil, width: 64, height: 48, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    canvas.setFillColor(red: 0, green: 0, blue: 0, alpha: 1)
    canvas.fill(CGRect(x: 0, y: 0, width: 40, height: 32))
    let partial = try #require(canvas.makeImage())
    #expect(!coversWindow(NSBitmapImageRep(cgImage: partial)))
    canvas.fill(CGRect(x: 1, y: 1, width: 62, height: 46))
    let complete = try #require(canvas.makeImage())
    #expect(coversWindow(NSBitmapImageRep(cgImage: complete)))
}
#endif
