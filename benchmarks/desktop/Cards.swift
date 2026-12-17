import AppKit

// Render share cards straight from a completed Pulse report.
// swift Cards.swift report.json output-directory path-to-fold-rounded-256.png path-to-pulse-window.jpg
struct Metric: Decodable { let median: Double }
struct Row: Decodable {
    let variant: String
    let appBytes, zipBytes, cleanMs, rebuildMs: Metric
    let n: Int
}
struct Report: Decodable {
    struct Machine: Decodable {
        let chip, arch, macOS: String
        let iconBytes: Double
    }
    struct Git: Decodable { let commit: String }
    let git: Git
    let environment: Machine
    let summary: [Row]
}

let arguments = CommandLine.arguments
precondition(arguments.count == 5, "Supply the report, output directory, Fold PNG and Pulse screenshot")
let data = try Data(contentsOf: URL(fileURLWithPath: arguments[1]))
let report = try JSONDecoder().decode(Report.self, from: data)
let machine = report.environment
precondition(report.summary.count == 7 && report.summary.allSatisfy { $0.n == 7 })
let folder = URL(fileURLWithPath: arguments[2], isDirectory: true)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
let logo = NSImage(contentsOfFile: arguments[3])!

let width = 1800
func rgb(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}
let ink = 0x16171C, gray = 0x535762, secondary = 0x606471, rule = 0xE0E0E5
let accent = 0xBE3449
func block(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ color: Int, _ radius: CGFloat = 0) {
    rgb(color).setFill()
    NSBezierPath(roundedRect: CGRect(x: x, y: y, width: w, height: h), xRadius: radius, yRadius: radius).fill()
}

@discardableResult
func label(_ text: String, _ x: CGFloat, _ center: CGFloat, _ pt: CGFloat, _ weight: NSFont.Weight,
           _ color: Int, right: Bool = false, digits: Bool = false, spacing: CGFloat = 0, maxWidth: CGFloat = 1650) -> CGFloat {
    let font = digits ? NSFont.monospacedDigitSystemFont(ofSize: pt, weight: weight) : NSFont.systemFont(ofSize: pt, weight: weight)
    let word = NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: rgb(color), .kern: spacing])
    let size = word.size()
    precondition(size.width <= maxWidth && (right ? x : x + size.width) <= CGFloat(width) - 60, "Text overflow: \(text)")
    let origin = NSPoint(x: round(right ? x - size.width : x), y: round(center - size.height / 2))
    word.draw(at: origin)
    return right ? origin.x : origin.x + size.width
}

func score() {
    let notes = ["x...x...x...x...", "..x...xx..x...x.", "x.x.x.x.x.x.x.x.", ".x..xx...x.xx..x"]
    let colors = [0xFF705B, 0xFFB428, 0x25B992, 0x9472F3]
    for (line, pattern) in notes.enumerated() {
        for (step, pad) in pattern.enumerated() {
            let extra = (step / 4) * 6
            block(CGFloat(1350 + step * 22 + extra), CGFloat(68 + line * 22), 18, 18, pad == "x" ? colors[line] : 0xE8E8ED, 5)
        }
    }
}

let names = [
    "swiftui": ("SwiftUI", "Swift"),
    "solid-jsc": ("Foreign Views", "Solid + JSC"),
    "react-jsc": ("Foreign Views", "React + JSC"),
    "tauri": ("Tauri", "WebKit"),
    "solid-bun": ("Foreign Views", "Solid + Bun"),
    "react-bun": ("Foreign Views", "React + Bun"),
    "electron": ("Electron", "Chromium"),
]
let mib = 1_048_576.0
func number(_ value: Double) -> String { String(format: "%.2f", locale: Locale(identifier: "en_US_POSIX"), value) }

func render(_ name: String, height: Int = 1160, draw: () -> Void) throws {
    let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let context = NSGraphicsContext(bitmapImageRep: image)!
    NSGraphicsContext.saveGraphicsState()
    context.cgContext.translateBy(x: 0, y: CGFloat(height))
    context.cgContext.scaleBy(x: 1, y: -1)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context.cgContext, flipped: true)
    block(0, 0, CGFloat(width), CGFloat(height), 0xFFFFFF)
    draw()
    NSGraphicsContext.restoreGraphicsState()
    try image.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
}

func comparison(builds: Bool) {
    logo.draw(in: CGRect(x: 78, y: 57, width: 60, height: 60), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    let end = label("Foreign Views", 155, 87, 37, .semibold, ink, spacing: -0.8)
    block(end + 26, 70, 2, 36, 0xD3D3D8)
    label("Pulse  /  64-pad sequencer", end + 52, 87, 34, .medium, gray, spacing: -0.4)
    score()
    label(builds ? "Time to build and sign a Mac app" : "Mac app size by framework", 75, 189, 82, .bold, ink, spacing: -1.0, maxWidth: 1510)
    let cols: [CGFloat] = [102, 570, 1300, 1696]
    block(76, 270, 1648, 75, 0xF1F2F5, 15)
    for (idx, name) in ["Framework", "Stack", builds ? "Clean release" : "Signed app", builds ? "After one edit" : "ZIP"].enumerated() {
        label(name, cols[idx], 307, 34, .semibold, gray, right: idx >= 2, spacing: -0.4)
    }
    let rows = report.summary.sorted {
        builds ? $0.cleanMs.median < $1.cleanMs.median : $0.appBytes.median < $1.appBytes.median
    }
    for (i, row) in rows.enumerated() {
        let (framework, stack) = names[row.variant]!
        let y = CGFloat(393 + i * 90)
        label(framework, cols[0], y, 43, .semibold, ink, spacing: -0.45, maxWidth: 440)
        label(stack, cols[1], y, 42, .regular, gray, spacing: -0.5, maxWidth: 350)
        let pair = builds ? [row.cleanMs.median / 1000, row.rebuildMs.median / 1000] : [row.appBytes.median / mib, row.zipBytes.median / mib]
        for (j, value) in pair.enumerated() {
            let unit = builds ? "s" : "MiB"
            let unitStart = label(unit, cols[j + 2], y + 4, 33, .medium, secondary, right: true)
            label(number(value), unitStart - 12, y, 46, .semibold, j == 0 ? ink : 0x34446A, right: true, digits: true, spacing: -0.45, maxWidth: 240)
        }
        block(99, y + 45, 1602, 1.5, rule)
    }
    let details = "\(machine.chip)   ·   macOS \(machine.macOS)   ·   \(machine.arch)   ·   Median of 7 runs   ·   \(report.git.commit.prefix(7))"
    label(details, 79, 1036, 32, .medium, gray, spacing: -0.2)
    let note = builds ? "Electron starts prebuilt. Rebuilds reuse each app’s cache." :
        "All apps include the same \(number(machine.iconBytes / mib)) MiB icon. JSC = JavaScriptCore."
    label(note, 79, 1091, 30, .regular, secondary, maxWidth: 1090)
    label("github.com/851-labs/foreign-views", 1720, 1091, 30, .medium, accent, right: true)
}

// The portrait version shows the actual fixture and uses wider type on a phone.
func portrait() {
    let pulse = NSImage(contentsOfFile: arguments[4])!
    logo.draw(in: CGRect(x: 78, y: 55, width: 69, height: 69), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    label("Foreign Views", 168, 89, 45, .semibold, ink, spacing: -0.6)
    label("Pulse  /  64-pad sequencer", 1721, 89, 42, .medium, gray, right: true, spacing: -0.5)
    label("One Mac app, seven builds", 74, 208, 108, .bold, ink, spacing: -1.9)
    let frame = CGRect(x: 78, y: 315, width: 1644, height: round(1644 * pulse.size.height / pulse.size.width))
    precondition(frame.maxY < 1220, "Check the Pulse window aspect ratio")
    pulse.draw(in: frame, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: [.interpolation: NSImageInterpolation.high.rawValue])

    let cols: [CGFloat] = [100, 1340, 1700]
    block(76, 1252, 1648, 91, 0xF1F2F5, 16)
    for (i, name) in ["Implementation", "Signed app", "ZIP"].enumerated() {
        label(name, cols[i], 1297, 47, .semibold, gray, right: i > 0, spacing: -0.45)
    }
    let rows = report.summary.sorted { $0.appBytes.median < $1.appBytes.median }
    for (i, row) in rows.enumerated() {
        let (framework, stack) = names[row.variant]!
        let y = CGFloat(1393 + i * 96)
        let end = label(framework, cols[0], y, 56, .semibold, ink, spacing: -0.75)
        if framework == "Foreign Views" {
            label("·  " + stack, end + 18, y, 55, .regular, gray, spacing: -0.7, maxWidth: 970 - end)
        }
        for (j, bytes) in [row.appBytes.median, row.zipBytes.median].enumerated() {
            let start = label("MiB", cols[j + 1], y + 5, 40, .medium, gray, right: true)
            label(number(bytes / mib), start - 14, y, 57, .semibold, j == 0 ? ink : 0x34446A, right: true, digits: true, spacing: -0.5, maxWidth: 240)
        }
        block(99, y + 48, 1602, 2, rule)
    }
    label("Median of 7 runs  ·  \(machine.chip)  ·  macOS \(machine.macOS)  ·  \(machine.arch)  ·  \(report.git.commit.prefix(7))", 79, 2088, 41, .medium, gray, spacing: -0.4)
    label("Each app includes the same \(number(machine.iconBytes / mib)) MiB icon. JSC = system JavaScriptCore.", 79, 2148, 40, .regular, gray)
}

try render("pulse-sizes.png") { comparison(builds: false) }
try render("pulse-builds.png") { comparison(builds: true) }
try render("pulse-portrait.png", height: 2250, draw: portrait)
