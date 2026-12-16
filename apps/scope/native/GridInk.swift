import AppKit
import ForeignViewsModules

/// A macOS color well. The shared color panel and color management stay native.
@MainActor final class GridInk: NSObject, NativeComponent {
    typealias Options = GridInkOptions
    let well = NSColorWell(style: .minimal)
    let events: GridInkEvents
    var view: NSView { well }
    init(context: NativeContext) {
        events = GridInkEvents(context: context)
        super.init()
        well.target = self
        well.action = #selector(changed)
        well.setAccessibilityLabel("Grid color")
    }
    func update(_ options: Options) {
        let rgb = options.rgb
        well.color = NSColor(srgbRed: CGFloat((rgb >> 16) & 255) / 255,
                             green: CGFloat((rgb >> 8) & 255) / 255,
                             blue: CGFloat(rgb & 255) / 255, alpha: 1)
    }
    @objc private func changed() {
        guard let color = well.color.usingColorSpace(.sRGB) else { return }
        func byte(_ channel: CGFloat) -> Int { Int((min(1, max(0, channel)) * 255).rounded()) }
        events.onColor(byte(color.redComponent) << 16 | byte(color.greenComponent) << 8 | byte(color.blueComponent))
    }
    func dismantle() {
        well.deactivate()
        well.action = nil
        well.target = nil
    }
}
