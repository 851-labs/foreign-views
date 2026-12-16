import SwiftUI

// A view only needs a new animation transaction when one of these targets
// changes. Comparing the full Props would also compare the Metal buffers or
// start a layout animation on every edit to a text field.
struct MotionTarget: Equatable {
    var opacity: Double
    var offset: CGSize = .zero
    var scale: CGFloat = 1
    var angle: Double = 0
    var width, height, radius: CGFloat?
    var foreground, background, border, tint: Int?
    var backgroundOpacity: Double?

    init(_ p: Props) {
        opacity = p.opacity ?? 1
        guard p.animation != nil else { return } // Legacy fade only watches opacity.
        offset = CGSize(width: p.offsetX ?? 0, height: p.offsetY ?? 0)
        scale = p.scaleEffect ?? 1
        angle = p.rotation ?? 0
        width = p.width
        height = p.height
        radius = p.radius
        foreground = p.color
        background = p.background
        backgroundOpacity = p.backgroundOpacity
        border = p.border
        tint = p.tint
    }
}

extension Props {
    var nativeAnimation: Animation? {
        guard let animation else {
            return fade.flatMap { $0 > 0 ? .easeInOut(duration: $0) : nil }
        }
        let seconds = duration ?? 0.35
        guard seconds > 0 else { return nil }
        let bounce = Swift.min(1, Swift.max(-1, bounceAmount ?? 0))
        switch animation {
        case "spring": return .spring(duration: seconds, bounce: bounce)
        case "snappy": return .snappy(duration: seconds, extraBounce: bounce)
        case "linear": return .linear(duration: seconds)
        case "easeIn": return .easeIn(duration: seconds)
        case "easeOut": return .easeOut(duration: seconds)
        case "easeInOut": return .easeInOut(duration: seconds)
        default: return nil
        }
    }
}

struct NativeMotion: ViewModifier {
    let p: Props
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .scaleEffect(p.scaleEffect ?? 1)
            .rotationEffect(.degrees(p.rotation ?? 0))
            .offset(x: p.offsetX ?? 0, y: p.offsetY ?? 0)
            .opacity(p.opacity ?? 1)
            .animation(reduceMotion ? nil : p.nativeAnimation, value: MotionTarget(p))
    }
}

struct VisualMaterial: NSViewRepresentable {
    let name: String

    func makeNSView(context: Context) -> NSVisualEffectView { NSVisualEffectView() }
    func updateNSView(_ view: NSVisualEffectView, context: Context) {
        switch name {
        case "sidebar": view.material = .sidebar
        case "headerView": view.material = .headerView
        case "underWindowBackground": view.material = .underWindowBackground
        default: view.material = .popover
        }
        view.blendingMode = name == "sidebar" || name == "underWindowBackground"
            ? .behindWindow : .withinWindow
    }
}

// Keep the message content in its regular rounded rectangle. The small tail
// extends beyond its bottom edge without changing wrapping or stack spacing.
struct MessageBubble: Shape {
    var radius: CGFloat
    let leading: Bool

    var layoutDirectionBehavior: LayoutDirectionBehavior { .mirrors }
    var animatableData: CGFloat {
        get { radius }
        set { radius = newValue }
    }

    func path(in rect: CGRect) -> Path {
        let body = RoundedRectangle(cornerRadius: max(0, radius), style: .continuous).path(in: rect)
        let factor = min(1, rect.width / 32, rect.height / 32)
        guard factor > 0 else { return body }
        func point(_ inset: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: leading ? rect.minX + inset * factor : rect.maxX - inset * factor,
                    y: rect.maxY + y * factor)
        }
        var tail = Path()
        tail.move(to: point(20, -2))
        tail.addCurve(to: point(7, 5), control1: point(14, -1), control2: point(11, 4))
        tail.addCurve(to: point(2, -8), control1: point(4, 6), control2: point(13, 3))
        tail.addLine(to: point(18, -13))
        tail.closeSubpath()
        return body.union(tail)
    }
}
