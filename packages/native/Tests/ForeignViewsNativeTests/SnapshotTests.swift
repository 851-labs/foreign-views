#if DEBUG
import AppKit
import PDFKit
import Testing
import WebKit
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

@Test @MainActor func hiddenPreviewCapturesMetalWebKitAndWindowColor() async throws {
    _ = NSApplication.shared
    let rect = NSRect(x: 0, y: 0, width: 240, height: 96)
    let window = WindowPresentation.hiddenWindow(rect: rect, style: [.borderless])
    window.isReleasedWhenClosed = false
    window.backgroundColor = .blue
    let root = NSView(frame: rect)
    window.contentView = root
    let shader = "fragment float4 fvFragment(FVVertex v [[stage_in]]) { return float4(1,0,0,1); }"
    let element = Element(id: 1, kind: .metal, props: Props(shader: shader, paused: true),
                          sink: { _,_,_,_,_,_ in })
    let metal = try #require(element.project().view as? Canvas)
    metal.frame = NSRect(x: 0, y: 0, width: 80, height: 96)
    root.addSubview(metal)
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    let web = WKWebView(frame: NSRect(x: 80, y: 0, width: 80, height: 96), configuration: config)
    root.addSubview(web)
    web.loadHTMLString("<body style='background:#00ff00'></body>", baseURL: nil)
    defer { element.dispose(); web.stopLoading(); window.close() }
    let bitmap = try await offscreenBitmap(window)
    func sample(_ sixth: Int) throws -> NSColor {
        try #require(bitmap.colorAt(x: bitmap.pixelsWide * sixth / 6, y: bitmap.pixelsHigh / 2)?.usingColorSpace(.sRGB))
    }
    // ColorSync can change absolute values when the display has a wide gamut.
    // The three regions must retain distinct, opaque primary colors.
    let red = try sample(1), green = try sample(3), blue = try sample(5)
    #expect(red.redComponent > max(red.greenComponent, red.blueComponent) + 0.25)
    #expect(green.greenComponent > max(green.redComponent, green.blueComponent) + 0.25)
    #expect(blue.blueComponent > max(blue.redComponent, blue.greenComponent) + 0.25)
    #expect([red, green, blue].allSatisfy { $0.alphaComponent > 0.99 })
    #expect(metal.isPaused && metal.subviews.isEmpty)
    #expect(!web.subviews.contains { $0 is NSImageView })
    #expect(!window.isVisible && !window.isKeyWindow && !window.canBecomeKey && !window.canBecomeMain)
}

@Test @MainActor func hiddenPreviewCapturesPDFPageAndRestoresTheView() async throws {
    _ = NSApplication.shared
    let rect = NSRect(x: 0, y: 0, width: 200, height: 160)
    let window = WindowPresentation.hiddenWindow(rect: rect, style: [.borderless])
    window.isReleasedWhenClosed = false
    let pdf = PDFView(frame: rect)
    window.contentView = pdf
    defer { pdf.document = nil; window.close() }
    let image = NSImage(size: rect.size, flipped: false) { bounds in
        NSColor.white.setFill()
        bounds.fill()
        NSColor.magenta.setFill()
        bounds.insetBy(dx: 50, dy: 40).fill()
        return true
    }
    let document = PDFDocument()
    document.insert(try #require(PDFPage(image: image)), at: 0)
    pdf.displayMode = .singlePage
    pdf.document = document
    pdf.autoScales = true
    pdf.layoutDocumentView()
    let bitmap = try await offscreenBitmap(window)
    let center = try #require(bitmap.colorAt(x: bitmap.pixelsWide / 2, y: bitmap.pixelsHigh / 2)?.usingColorSpace(.sRGB))
    #expect(min(center.redComponent, center.blueComponent) > center.greenComponent + 0.25)
    #expect(!pdf.subviews.contains { $0 is NSImageView })
    #expect(!window.isVisible && !window.isKeyWindow)
}
#endif
