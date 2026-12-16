import CoreGraphics
import CoreText
import Foundation

/// Original vector plates. Each title, line of prose and caption is a real
/// Core Text run so that PDFKit can find, select and copy it at any zoom.
enum Atlas {
    struct Plate {
        let title: [String]
        let caption: String
        let lines: [String]
        let dark, light, ink, edge: Int

        init(_ a: String, _ b: String, _ caption: String, _ lines: [String], _ colors: (Int, Int, Int, Int)) {
            title = [a, b]
            self.caption = caption
            self.lines = lines
            (dark, light, ink, edge) = colors
        }
    }

    static let plates = [
        Plate("Sea", "nettle", "Filament", [
            "A copper bell lifts in the dark.",
            "Its threads keep a record of the",
            "current long after it has turned."
        ], (0x071c2a, 0x11505a, 0xff764a, 0xffe6a4)),
        Plate("Feather", "star", "Branch", [
            "Each arm carries a row of smaller",
            "arms. Fold a feather in half and",
            "the pattern begins again."
        ], (0x191530, 0x472665, 0xfa729d, 0xffefff)),
        Plate("Sand", "dollar", "Rosette", [
            "Five petals cut through a pale disc.",
            "A small field of pinholes catches",
            "the last light on the sand."
        ], (0x143c35, 0x356b52, 0xd6c87e, 0xfff7cf)),
        Plate("Sea", "anemone", "Whorl", [
            "A garden turns toward the current.",
            "Trace a single thread back to its",
            "root in the turquoise ring."
        ], (0x111f4d, 0x124879, 0x5dacce, 0xc1fff8)),
        Plate("Sea", "fan", "Network", [
            "The current draws a branching map.",
            "A hundred little roads lead away",
            "from the same point on the rock."
        ], (0x271a29, 0x643036, 0xff644d, 0xffcf89)),
        Plate("Nautilus", "", "Spiral", [
            "A line curls inward to a tiny room.",
            "Each chamber echoes the shape",
            "of the one that came before."
        ], (0x061f42, 0x274e78, 0xe4a165, 0xfff4dd)),
    ]
    static var titles: [String] {
        plates.map { $0.title.filter { !$0.isEmpty }.joined(separator: " ") }
    }

    // Lazy, local and independent of window size. PDF drawing happens on a
    // background task. A reopened guide reuses the original bytes.
    static let data: Data? = {
        var bounds = CGRect(x: 0, y: 0, width: 840, height: 616)
        let buffer = NSMutableData()
        let info = [kCGPDFContextTitle: "Drift · Ocean Studies", kCGPDFContextCreator: "Folio"]
        guard let sink = CGDataConsumer(data: buffer),
              let g = CGContext(consumer: sink, mediaBox: &bounds, info as CFDictionary) else { return nil }
        for (index, plate) in plates.enumerated() {
            g.beginPDFPage(nil)
            Drawing(g, plate, index).page(bounds)
            g.endPDFPage()
        }
        g.closePDF()
        return buffer as Data
    }()
}

final class Drawing {
    let g: CGContext
    let plate: Atlas.Plate
    let index: Int
    var seed: UInt64
    let tau = Double.pi * 2
    let paper = 0xfff9eb
    var ink: Int { plate.ink }
    var edge: Int { plate.edge }

    init(_ g: CGContext, _ plate: Atlas.Plate, _ index: Int) {
        self.g = g
        self.plate = plate
        self.index = index
        seed = UInt64(index + 61)
    }

    func rand() -> Double {
        seed = seed &* 6364136223846793005 &+ 1442695040888963407
        return Double(seed >> 32) / 4294967296
    }

    func color(_ rgb: Int, _ alpha: Double = 1) -> CGColor {
        CGColor(red: Double(rgb >> 16) / 255, green: Double(rgb >> 8 & 255) / 255,
                blue: Double(rgb & 255) / 255, alpha: alpha)
    }

    func dot(_ x: Double, _ y: Double, _ r: Double, _ rgb: Int, _ alpha: Double = 1) {
        g.setFillColor(color(rgb, alpha))
        g.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r*2, height: r*2))
    }

    func line(_ points: [CGPoint], _ width: Double, _ rgb: Int, _ alpha: Double = 1) {
        g.setStrokeColor(color(rgb, alpha))
        g.setLineWidth(width)
        g.addLines(between: points)
        g.strokePath()
    }

    func curve(_ count: Int, _ width: Double, _ rgb: Int, _ opacity: Double,
               _ sample: (Double) -> CGPoint) {
        line((0...count).map { sample(Double($0) / Double(count)) }, width, rgb, opacity)
    }

    func glow(_ x: Double, _ y: Double, _ r: Double, _ rgb: Int, _ opacity: Double) {
        // In a PDF shading the gradient's varying color alpha can be lost.
        // Use constant-alpha layers so the glow survives a PDF round trip.
        let layers = 96
        let alpha = 1 - pow(1 - min(opacity, 0.9), 1/Double(layers))
        for i in 1...layers { dot(x, y, r*Double(i)/Double(layers), rgb, alpha) }
    }

    private func write(_ value: String, _ x: Double, _ y: Double, _ size: Double,
                       _ face: String, _ rgb: Int, _ spacing: Double = 0, _ alpha: Double = 1) {
        let font = CTFontCreateWithName(face as CFString, size, nil)
        let attrs = [
            kCTFontAttributeName: font as Any, kCTForegroundColorAttributeName: color(rgb, alpha),
            kCTKernAttributeName: spacing, kCTLigatureAttributeName: 0,
        ] as CFDictionary
        guard let text = CFAttributedStringCreate(nil, value as CFString, attrs) else { return }
        g.textMatrix = .identity
        g.textPosition = CGPoint(x: x, y: y)
        CTLineDraw(CTLineCreateWithAttributedString(text), g)
    }

    private func rule(_ y: Double) {
        line([CGPoint(x: 48, y: y), CGPoint(x: 792, y: y)], 0.55, paper, 0.44)
    }

    func page(_ bounds: CGRect) {
        g.setFillColor(color(plate.dark))
        g.fill(bounds)
        glow(629, 423, 582, plate.light, 0.82)
        g.setLineCap(.round)
        g.setLineJoin(.round)

        // Plankton and a faint sighting circle behind the main linework.
        for _ in 0..<910 {
            let x = rand() * 840
            let radius = pow(rand(), 6) * 1.14 + 0.18
            dot(x, rand()*616, radius, paper, (x < 320 ? 0.15 : 0.44)*rand())
        }
        g.saveGState()
        g.translateBy(x: 571, y: 302)
        curve(192, 0.45, paper, 0.22) { t in .init(x: cos(t*tau)*201, y: sin(t*tau)*201) }
        for i in 0..<120 {
            let a = Double(i)*tau/120
            let r: Double = i % 10 == 0 ? 209 : 204
            line([CGPoint(x: cos(a)*201, y: sin(a)*201), CGPoint(x: cos(a)*r, y: sin(a)*r)], 0.55, paper, 0.36)
        }
        switch index {
        case 0: nettle()
        case 1: feather()
        case 2: dollar()
        case 3: anemone()
        case 4: fan()
        default: shell()
        }
        g.restoreGState()

        rule(539)
        rule(68)
        let sans = "AvenirNext-Medium", bold = "AvenirNext-DemiBold"
        write("DRIFT", 49, 560, 15, bold, paper, 3.6)
        write("OCEAN  STUDIES", 155, 561, 10, sans, paper, 2.2, 0.74)
        write("VOL.  01", 729, 561, 10, sans, paper, 1.8)
        let number = "0" + String(index + 1)
        write("PLATE    " + number, 51, 464, 11, bold, edge, 2.4)
        let size: Double = index == 3 || index == 1 ? 74 : 88
        if plate.title[1].isEmpty {
            write(plate.title[0], 44, 355, 80, "Baskerville-Italic", paper, -2)
        } else {
            write(plate.title[0], 45, 367, size, "Baskerville", paper, -2)
            write(plate.title[1], 47, 294, size, "Baskerville-Italic", paper, -1.5)
        }
        for (i, text) in plate.lines.enumerated() {
            write(text, 52, 221 - Double(i)*25, 16, sans, paper, 0, 0.84)
        }
        for i in 0...3 {
            dot(54 + Double(i)*16, 117, 4.5, [plate.light, ink, edge, paper][i])
        }
        write(plate.caption.uppercased(), 50, 37, 10, bold, edge, 2.1)
        write("A STUDY IN FORM", 359, 37, 9, sans, paper, 1.8, 0.66)
        write(number + "    /    06", 725, 37, 10, bold, paper, 1.2)
    }
}
