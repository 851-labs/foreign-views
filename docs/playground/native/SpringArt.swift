import SwiftUI

struct DotGrid: View {
    var body: some View {
        Canvas { context, size in
            var dots = Path()
            for y in stride(from: 7.0, to: size.height, by: 15) {
                for x in stride(from: 7.0, to: size.width, by: 15) {
                    dots.addEllipse(in: CGRect(x: x, y: y, width: 1.55, height: 1.55))
                }
            }
            context.fill(dots, with: .color(.black.opacity(0.13)))
        }
    }
}

struct SpringArt: View {
    let x: CGFloat

    var body: some View {
        Canvas { context, _ in
            let width = x - 210.5
            let pitch = width / 10
            var front = Path(), back = Path(), ends = Path()
            ends.move(to: CGPoint(x: 169, y: 69))
            ends.addCurve(to: CGPoint(x: 156, y: 104),
                control1: CGPoint(x: 150, y: 69), control2: CGPoint(x: 185, y: 104))
            ends.move(to: CGPoint(x: x - 41.5, y: 69))
            ends.addCurve(to: CGPoint(x: x - 32, y: 104),
                control1: CGPoint(x: x - 25, y: 69), control2: CGPoint(x: x - 47, y: 104))
            for i in 0..<10 {
                let top = 169 + CGFloat(i) * pitch
                turn(&back, at: top + pitch, step: -pitch / 2, depth: -13.5)
                turn(&front, at: top, step: pitch / 2, depth: 13.5)
            }
            context.drawLayer { shadow in
                shadow.addFilter(.blur(radius: 5))
                let coil = CGRect(x: 159, y: 148, width: width + 24, height: 8)
                shadow.fill(Path(ellipseIn: coil), with: .color(.black.opacity(0.16)))
                let base = CGRect(x: x - 30, y: 140, width: 60, height: 9)
                shadow.fill(Path(ellipseIn: base), with: .color(.black.opacity(0.22)))
            }
            let thick = StrokeStyle(lineWidth: 8.5, lineCap: .round)
            let core = StrokeStyle(lineWidth: 7.2, lineCap: .round)
            context.stroke(back, with: .color(Color(white: 0.25)), style: thick)
            context.stroke(back, with: chrome([0.82, 0.5, 0.43, 0.34, 0.23, 0.14, 0.45]), style: core)
            context.stroke(back.offsetBy(dx: -2, dy: 0), with: .color(.white.opacity(0.28)), lineWidth: 1.3)
            context.stroke(ends, with: .color(Color(white: 0.3)), style: thick)
            context.stroke(ends, with: chrome([0.48, 0.95, 0.56, 0.25], to: 112), style: core)
            context.stroke(front, with: .color(Color(white: 0.31)), style: thick)
            context.stroke(front, with: chrome([0.45, 0.9, 0.66, 0.85, 0.62, 0.36, 0.86, 0.94, 0.54]), style: core)
            context.translateBy(x: -1.2, y: 0)
            context.stroke(front, with: chrome([0.66, 1, 0.9, 1, 0.85, 0.47, 1, 1, 0.7]),
                style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
        }
        .overlay(alignment: .topLeading) {
            anchor.position(x: 154.5, y: 103)
            puck.position(x: x, y: 104)
        }
        .accessibilityHidden(true)
    }

    // Two cubic quarter arcs form a half-turn. Increasing the pitch stretches
    // the wire horizontally while preserving its diameter and depth.
    private func turn(_ path: inout Path, at x: CGFloat, step: CGFloat, depth: CGFloat) {
        let k: CGFloat = 0.552285
        let mid = x + depth + step / 2
        path.move(to: CGPoint(x: x, y: 69))
        path.addCurve(to: CGPoint(x: mid, y: 103.5),
            control1: CGPoint(x: x + k * depth, y: 69),
            control2: CGPoint(x: mid - k * step / 2, y: 103.5 - k * 34.5))
        path.addCurve(to: CGPoint(x: x + step, y: 138),
            control1: CGPoint(x: mid + k * step / 2, y: 103.5 + k * 34.5),
            control2: CGPoint(x: x + step + k * depth, y: 138))
    }

    private func chrome(_ values: [Double], to: CGFloat = 142) -> GraphicsContext.Shading {
        .linearGradient(Gradient(colors: values.map { Color(white: $0) }),
            startPoint: CGPoint(x: 0, y: 65), endPoint: CGPoint(x: 0, y: to))
    }

    private var anchor: some View {
        RoundedRectangle(cornerRadius: 7)
            .fill(.linearGradient(colors: [.white, Color(white: 0.77)], startPoint: .top, endPoint: .bottom))
            .overlay { RoundedRectangle(cornerRadius: 7).stroke(.black.opacity(0.25), lineWidth: 0.75) }
            .frame(width: 13, height: 94)
            .background { RoundedRectangle(cornerRadius: 7).fill(Color(white: 0.63)).offset(x: 3) }
            .overlay {
                ForEach([-38, 38], id: \.self) { y in
                    Circle().fill(Color(white: 0.77).gradient).frame(width: 7, height: 7)
                        .overlay { Circle().stroke(.black.opacity(0.3), lineWidth: 0.75) }
                        .overlay { Capsule().fill(.black.opacity(0.48)).frame(width: 5, height: 1.5).rotationEffect(.degrees(-45)) }
                        .offset(y: CGFloat(y))
                }
            }
            .shadow(color: .black.opacity(0.18), radius: 2, y: 2)
    }

    private var puck: some View {
        ZStack {
            Circle().fill(Color(red: 0.73, green: 0.19, blue: 0.03)).offset(y: 4)
            Circle().fill(.linearGradient(colors: [
                Color(red: 1, green: 0.49, blue: 0.2), Color(red: 1, green: 0.31, blue: 0.08)
            ], startPoint: .top, endPoint: .bottom).shadow(.inner(color: .black.opacity(0.18), radius: 2, y: 2)))
            Circle().strokeBorder(.linearGradient(colors: [.white.opacity(0.53), .clear, .black.opacity(0.23)],
                startPoint: .top, endPoint: .bottom), lineWidth: 3)
            Circle().strokeBorder(.white.opacity(0.24), lineWidth: 0.7).padding(3)
            HStack(spacing: 3.75) {
                ForEach(-1...1, id: \.self) { i in
                    Capsule().fill(Color(red: 0.75, green: 0.23, blue: 0.05).shadow(.inner(radius: 1, y: 1)))
                        .frame(width: 3.75, height: i == 0 ? 24 : 18)
                        .shadow(color: .white.opacity(0.5), radius: 0, y: 1)
                }
            }
        }
        .frame(width: 70, height: 70)
        .compositingGroup()
        .shadow(color: .black.opacity(0.13), radius: 4, y: 5)
    }
}
