import SwiftUI

/// Decorative landscape, in the coordinate space of the full window.
struct Headlands: View {
    var body: some View {
        Canvas { ctx, size in
            let w = size.width, h = size.height
            let bounds = Path(CGRect(origin: .zero, size: size))
            let sun = CGPoint(x: w * 0.74, y: h * 0.30)
            let r = min(w * 0.058, h * 0.082)
            ctx.fill(bounds, with: .linearGradient(Gradient(stops: [
                .init(color: Color(hex: 0x8abdd1), location: 0),
                .init(color: Color(hex: 0xf2d3b0), location: 0.26),
                .init(color: Color(hex: 0xffac7d), location: 0.44),
                .init(color: Color(hex: 0x245564), location: 0.68),
                .init(color: Color(hex: 0x092f43), location: 1),
            ]), startPoint: .zero, endPoint: CGPoint(x: 0, y: h)))
            ctx.fill(bounds, with: .radialGradient(Gradient(colors: [
                Color(hex: 0xffde95), Color(hex: 0xffc67c).opacity(0.7), .clear
            ]), center: sun, startRadius: r, endRadius: r * 3.7))
            ctx.fill(Path(ellipseIn: CGRect(x: sun.x-r, y: sun.y-r, width: 2*r, height: 2*r)),
                     with: .color(Color(hex: 0xfff6cb)))

            // A few crooked wind streaks and gulls give the sky scale.
            for (x, y, width) in [(0.59,0.21,0.074),(0.625,0.22,0.085),(0.82,0.24,0.11),
                                  (0.87,0.23,0.028),(0.48,0.30,0.09),(0.45,0.31,0.045)] {
                var p = Path()
                p.move(to: CGPoint(x: w*x,y: h*y))
                p.addQuadCurve(to: CGPoint(x: w*(x+width), y:h*y),
                               control: CGPoint(x:w*(x+width*0.35), y:h*y-4))
                ctx.fill(p, with: .color(.white.opacity(0.44)))
            }
            for (x, y, s) in [(0.472,0.20,1.0),(0.505,0.23,0.63),(0.437,0.245,0.49)] {
                let a = x*w, b = y*h
                var p = Path()
                p.move(to: CGPoint(x:a-12*s, y:b-6*s))
                p.addQuadCurve(to: CGPoint(x:a,y:b), control: CGPoint(x:a-6*s,y:b-7*s))
                p.addQuadCurve(to: CGPoint(x:a+13*s,y:b-4*s), control: CGPoint(x:a+6*s,y:b-6*s))
                ctx.stroke(p, with: .color(Color(hex:0x204154).opacity(0.85)), style: .init(lineWidth: s*1.85, lineCap: .round))
            }

            func ridge(_ foreground: Int, _ points: [(CGFloat,CGFloat)]) {
                var p = Path()
                p.move(to: CGPoint(x: 0, y: h))
                for (i, point) in points.enumerated() {
                    let (x, y) = point
                    if i > 0 {
                        let prev = points[i-1]
                        let steps = max(1,Int((x - prev.0) * 450))
                        for j in 1..<steps {
                            let t = CGFloat(j)/CGFloat(steps)
                            let u = prev.0 + (x-prev.0)*t
                            let v = prev.1 + (y-prev.1)*t
                            let offset = 0.9 * sin(570*u) + 1.1 * sin(303*u) + 0.65 * sin(86*u)
                            p.addLine(to: CGPoint(x: u*w, y: v*h+offset))
                        }
                    }
                    p.addLine(to: CGPoint(x: w*x,y: h*y))
                }
                p.addLine(to: CGPoint(x: w, y: h))
                p.closeSubpath()
                ctx.fill(p, with: .color(Color(hex:foreground)))
            }
            ridge(0xc48c80, [(0,0.47),(0.23,0.39),(0.29,0.36),(0.34,0.365),(0.40,0.39),
                (0.45,0.365),(0.53,0.32),(0.57,0.34),(0.62,0.35),(0.69,0.40),
                (0.75,0.43),(0.84,0.39),(0.95,0.31),(1,0.3)])
            ridge(0x806f7f, [(0,0.4),(0.16,0.365),(0.31,0.39),(0.41,0.415),(0.50,0.385),
                (0.54,0.39),(0.64,0.445),(0.74,0.458),(0.84,0.408),(0.91,0.315),(1,0.28)])
            ridge(0x405c6b, [(0,0.31),(0.06,0.325),(0.14,0.38),(0.17,0.38),(0.25,0.42),
                (0.35,0.425),(0.455,0.465),(0.62,0.47),(0.74,0.49),(0.79,0.43),(0.855,0.404),
                (0.871,0.375),(0.94,0.345),(0.975,0.305),(1,0.30)])
            ridge(0x173c4c, [(0,0.355),(0.07,0.39),(0.105,0.384),(0.16,0.421),(0.19,0.43),
                (0.24,0.475),(0.42,0.5),(0.70,0.5),(0.865,0.45),(0.91,0.412),(0.98,0.39),(1,0.368)])
            let sea = CGRect(x:0,y:h*0.46,width:w,height:h*0.54)
            ctx.fill(Path(sea), with: .linearGradient(Gradient(colors: [
                Color(hex:0x285467), Color(hex:0x0b3147), Color(hex:0x092b41)
            ]), startPoint: CGPoint(x:0,y:sea.minY), endPoint: CGPoint(x:0,y:h*0.77)))
            for i in 0..<34 {
                let y = 0.46*h + CGFloat(i)*2.3
                let width = r * (1.9 + 0.62*sin(Double(i)*11.1))
                let line = CGRect(x: sun.x-width/2 + 13*sin(Double(i)*3.4), y: y, width: width, height: 1.1)
                ctx.fill(Path(ellipseIn: line), with: .color(Color(hex:0xffc082).opacity(0.75*(1-Double(i)/34))))
            }
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

extension Color {
    init(hex rgb: Int) {
        self.init(red: Double(rgb >> 16)/255, green: Double((rgb >> 8)&255)/255, blue: Double(rgb&255)/255)
    }
}
