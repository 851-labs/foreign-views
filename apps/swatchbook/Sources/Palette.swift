import SwiftUI

struct PanelInput: Encodable, Equatable, Sendable {
    let title: String
    let hue, saturation, brightness, rgb: Int

    init(_ title: String, _ shade: Shade) {
        self.title = title
        hue = shade.hue
        saturation = shade.saturation
        brightness = shade.brightness
        rgb = shade.rgb
    }
}

struct Edit: Decodable, Sendable {
    enum Channel: String, Decodable { case hue, saturation, brightness, rotate }
    let channel: Channel
    let value: Int?
}

struct Shade: Equatable {
    var hue, saturation, brightness: Int
    init(_ h: Int, _ s: Int, _ b: Int) {
        hue = h; saturation = s; brightness = b
    }

    mutating func apply(_ edit: Edit) {
        if edit.channel == .rotate { hue = (hue + 30) % 360; return }
        guard let n = edit.value else { return }
        switch edit.channel {
        case .hue: hue = min(359, max(0, n))
        case .saturation: saturation = min(100, max(0, n))
        case .brightness: brightness = min(100, max(0, n))
        case .rotate: break
        }
    }

    private var srgb: NSColor {
        NSColor(hue: Double(hue)/360, saturation: Double(saturation)/100,
                brightness: Double(brightness)/100, alpha: 1).usingColorSpace(.sRGB) ?? .black
    }
    var rgb: Int {
        let c = srgb
        return [c.redComponent, c.greenComponent, c.blueComponent].reduce(0) { packed, value in
            packed << 8 | min(255, max(0, Int((value*255).rounded())))
        }
    }
    var color: Color { Color(nsColor: srgb) }
    var code: String {
        let c = srgb
        return decimal("Color(.sRGB, red: %.5f, green: %.5f, blue: %.5f)", c.redComponent, c.greenComponent, c.blueComponent)
    }
}

// The code goes in a Swift source file even if the locale uses a decimal comma.
private func decimal(_ template: String, _ values: CVarArg...) -> String {
    String(format: template, locale: Locale(identifier: "en_US_POSIX"), arguments: values)
}

struct Palette: Equatable {
    let name: String
    var start, end: Shade
    static let all = [
        Palette(name: "Afterglow", start: Shade(322, 85, 79), end: Shade(28, 82, 100)),
        Palette(name: "Blue hour", start: Shade(240, 81, 96), end: Shade(185, 81, 99)),
        Palette(name: "Gelato", start: Shade(270, 71, 94), end: Shade(345, 41, 100)),
        Palette(name: "Orchard", start: Shade(173, 100, 47), end: Shade(74, 74, 90)),
        Palette(name: "Papaya", start: Shade(10, 97, 91), end: Shade(52, 87, 100)),
        Palette(name: "Eclipse", start: Shade(237, 74, 24), end: Shade(276, 82, 87)),
    ]

    var colors: [Color] { [start.color, end.color] }

    func source(_ direction: Direction) -> String {
        func point(_ p: UnitPoint) -> String { decimal("UnitPoint(x: %.5f, y: %.5f)", p.x, p.y) }
        return """
        LinearGradient(
            colors: [
                \(start.code),
                \(end.code)
            ],
            startPoint: \(point(direction.start)),
            endPoint: \(point(direction.end))
        )
        """
    }
}

struct Direction: Equatable {
    var degrees = 24
    var radians: Double { Double(degrees) * .pi / 180 }
    var start: UnitPoint { UnitPoint(x: 0.5 - cos(radians)/2, y: 0.5 - sin(radians)/2) }
    var end: UnitPoint { UnitPoint(x: 1 - start.x, y: 1 - start.y) }

    mutating func turn(_ by: Int) {
        degrees = (degrees + by + 360) % 360
    }
}
