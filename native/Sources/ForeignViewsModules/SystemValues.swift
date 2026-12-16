import AppKit
import SwiftUI

/// One instant, in integer milliseconds since 1970-01-01T00:00:00Z.
/// Picker display still follows the user's calendar and time zone.
public enum UnixMilliseconds: NativeValueAdapter {
    // Keep the input in the four-digit Gregorian year range.
    private static let range = -62_135_596_800_000...253_402_300_799_999
    public static func accepts(_ value: Int) -> Bool { range.contains(value) }
    public static func decode(_ value: Int) -> Date {
        Date(timeIntervalSince1970: Double(value) / 1_000)
    }
    public static func encode(_ value: Date) -> Int? {
        let ms = (value.timeIntervalSince1970 * 1_000).rounded()
        guard let n = Int(exactly: ms), accepts(n) else { return nil }
        return n
    }
}

/// A fixed 0xRRGGBBAA value in sRGB, including alpha. Values outside sRGB
/// are clipped. A pattern with no solid color cannot be encoded.
public enum AppKitColorRGBA8: NativeValueAdapter {
    public static func accepts(_ value: Int) -> Bool { UInt32(exactly:value) != nil }
    @MainActor public static func decode(_ value: Int) -> NSColor {
        func channel(_ shift: Int) -> CGFloat { CGFloat((value >> shift) & 255) / 255 }
        return NSColor(srgbRed:channel(24), green:channel(16), blue:channel(8), alpha:channel(0))
    }
    @MainActor public static func encode(_ value: NSColor) -> Int? {
        guard let rgb = value.usingColorSpace(.sRGB) else { return nil }
        var result = 0
        for component in [rgb.redComponent, rgb.greenComponent, rgb.blueComponent, rgb.alphaComponent] {
            guard component.isFinite else { return nil }
            let byte = Int((min(1, max(0, component)) * 255).rounded())
            result = (result << 8) | byte
        }
        return result
    }
}

/// Use the same wire format as NSColor. SwiftUI's concrete picker color is
/// resolved in the current appearance when it is written back to the binding.
public enum SwiftUIColorRGBA8: NativeValueAdapter {
    public static func accepts(_ value: Int) -> Bool { AppKitColorRGBA8.accepts(value) }
    @MainActor public static func decode(_ value: Int) -> Color {
        Color(nsColor: AppKitColorRGBA8.decode(value))
    }
    @MainActor public static func encode(_ value: Color) -> Int? {
        AppKitColorRGBA8.encode(NSColor(value))
    }
}
