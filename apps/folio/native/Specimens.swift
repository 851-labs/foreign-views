import CoreGraphics
import Foundation

// Curves use a local origin at the center of each plate, in PDF points.
// Everything stays vector-based, including the fine ribs, filaments and dots.
extension Drawing {
    private func polar(_ a: Double, _ r: Double) -> CGPoint {
        .init(x: r*cos(a), y: r*sin(a))
    }

    func nettle() {
        g.rotate(by: -0.25)
        glow(0, 85, 208, ink, 0.33)
        for i in 0..<38 {
            let x = 137*cos(Double(i)*tau/38)
            let length = rand()*102 + 170
            let phase = rand()*tau
            let amount = rand()*42 + 10
            curve(99, 0.44 + rand()*0.9, i % 3 == 0 ? edge : ink, 0.74) { t in
                let drift = amount * t * sin(phase + t*7) + sin(t*15 + phase)*6
                return CGPoint(x: x*(1 - 0.65*t) + drift, y: 67 - length*t + sin(t*20)*4)
            }
        }
        // Four folded ribbons consist of closely spaced, offset contour lines.
        for band in 0..<4 {
            let x = Double(band)*42 - 64
            let q = Double(band)*1.7
            for i in 0...22 {
                let w = Double(i)/22
                curve(170, 0.7, i % 5 == 0 ? edge : ink, 0.55) { t in
                    let a = t*9 + q
                    let center = x*(1 - 0.67*t) + sin(a)*19 + cos(a*1.9)*12
                    let ripple = sin(41*t + w*2 + q)
                    let r = (1-t)*19 + 2
                    let xx = center + r*((w-0.5)*1.7 + ripple*0.55)
                    let yy = 95 - t*(267 + q*8) + r*cos(41*t + w*2 + q)*0.56
                    return CGPoint(x: xx, y: yy)
                }
            }
        }
        // A translucent bell with ribs converging near the crown.
        let bell = CGMutablePath()
        bell.move(to: .init(x: -155, y: 69))
        bell.addCurve(to: .init(x: 0, y: 206), control1: .init(x: -152, y: 155), control2: .init(x: -86, y: 206))
        bell.addCurve(to: .init(x: 155, y: 69), control1: .init(x: 86, y: 206), control2: .init(x: 152, y: 155))
        bell.addQuadCurve(to: .init(x: -155, y: 69), control: .init(x: 0, y: 19))
        g.saveGState()
        g.addPath(bell)
        g.clip()
        g.setFillColor(color(ink, 0.36))
        g.fill(CGRect(x: -160, y: 20, width: 320, height: 194))
        glow(-51, 200, 148, edge, 0.66)
        glow(22, 61, 124, ink, 0.92)
        for i in 0...124 {
            let a = Double(i) * tau/124
            let x = 156 * cos(a)
            curve(40, i % 8 == 0 ? 1.3 : 0.48, i % 4 == 0 ? edge : ink, 0.64) { t in
                let s = 1.57*t
                let offset = sin(t*6)*4 + sin(25*t)*t
                return CGPoint(x: x*sin(s) + offset, y: 64 + 142*cos(s) + 24*sin(a)*sin(s))
            }
        }
        for _ in 0...1250 {
            dot(rand()*312-156, 40+rand()*170, 0.2 + pow(rand(),5)*1.85, edge, rand()*0.86)
        }
        g.restoreGState()
        g.addPath(bell)
        g.setLineWidth(1.2)
        g.setStrokeColor(color(edge, 0.86))
        g.strokePath()
        for i in 0...23 {
            let w = Double(i)/23
            curve(234, 0.84, i % 4 == 0 ? edge : ink, 0.93) { t in
                let a = t*Double.pi
                let undulation = sin(16*a)*4 + cos(64*a + 4*w)*2
                return CGPoint(x: -155*cos(a), y: 68 - (14 + 21*w)*sin(a) + undulation)
            }
        }
    }

    func feather() {
        glow(0, 0, 200, ink, 0.22)
        for arm in 0..<12 {
            g.rotate(by: tau/12)
            let length = 174 + 34*sin(Double(arm)*2.6)
            func spine(_ t: Double) -> CGPoint { polar(0.75*t*t, length*t) }
            curve(100, 3.1, ink, 0.75, spine)
            curve(100, 0.94, edge, 0.96, spine)
            for k in 3...57 {
                let t = Double(k)/59
                let p = spine(t)
                let r = 3 + 34*sin(t * Double.pi)
                for side in [-1.0, 1.0] {
                    let q = atan2(1.5*t*t,1) + 0.75*t*t
                    curve(16, 1.12, k % 3 == 0 ? edge : ink, 0.9) { u in
                        let e = self.polar(q + side*(1.13 - u*0.65), r*u)
                        return CGPoint(x: p.x + e.x, y: p.y + e.y)
                    }
                }
                dot(p.x, p.y, 1.3, edge)
            }
        }
        for i in 0...90 {
            let p = polar(Double(i)*2.4, sqrt(Double(i))*2.7)
            dot(p.x, p.y, 1.9, i % 4 == 0 ? ink : edge, 0.86)
        }
    }

    func dollar() {
        glow(0, 0, 228, edge, 0.38)
        dot(0,0,178,ink,0.24)
        for s in 0...40 {
            let f = Double(s)/40
            curve(260, s % 5 == 0 ? 1.38 : 0.68, edge, 0.8) { t in
                let a = t*self.tau
                let r = 108 + f*(67 + 4*sin(a*5)) + sin(a*25)*1.2
                return self.polar(a, r)
            }
        }
        for i in 0..<2750 {
            let p = polar(Double(i)*2.39996, 3.31*sqrt(Double(i)))
            dot(p.x, p.y, 0.36 + rand()*1.12, edge, 0.76)
        }
        for _ in 0..<5 {
            g.rotate(by: tau/5)
            for i in 0...26 {
                let w = Double(i)/26
                curve(120, 1.25, i % 5 == 0 ? plate.dark : edge, 0.93) { t in
                    let a = t*self.tau
                    return CGPoint(x: 59 + (34 + 22*w)*cos(a), y: (5 + 22*w)*sin(a)*(1 - cos(a)*0.32))
                }
            }
            curve(20, 7, plate.dark, 0.9) { t in .init(x: 131 + t*30, y: 0) }
        }
    }

    func anemone() {
        for k in (0...188).reversed() {
            g.rotate(by: 2.39996)
            let f = sqrt(Double(k)/188)
            let length = f*(130 + 56*rand()) + 22
            let twist = rand()*0.9
            let tint = k % 3 == 0 ? edge : ink
            let path: (Double) -> CGPoint = { t in
                let r = length*(0.46 + t*0.54)
                return self.polar(twist*0.42*t + sin(t*4)*0.09, r)
            }
            curve(25, 10, plate.dark, 0.72, path)
            curve(25, 7.5, tint, 0.49, path)
            curve(25, 1, edge, 0.92, path)
            let tip = path(1)
            dot(tip.x, tip.y, 5.7, tint, 0.96)
            dot(tip.x, tip.y, 3.2, ink)
            dot(tip.x, tip.y+1, 1.9, edge)
        }
    }

    func fan() {
        g.scaleBy(x: 0.74, y: 0.85)
        g.translateBy(x: 10, y: 18)
        func fork(_ p: CGPoint, angle: Double, length: Double, level: Int) {
            let turn = (rand()-0.5)*0.51
            let r = length * (rand()*0.28 + 0.81)
            func branch(_ t: Double) -> CGPoint {
                let e = polar(angle + turn*t, t*r)
                return .init(x: p.x+e.x, y: p.y+e.y)
            }
            let tip = branch(1)
            curve(6, max(0.55, Double(level)*0.78), ink, 0.92, branch)
            curve(6, 0.52, edge, 0.72, branch)
            if level == 0 {
                dot(tip.x,tip.y,0.8,edge)
                return
            }
            let split = 0.26 + 0.35*rand()
            fork(tip, angle: angle+turn+split, length: length*0.77, level: level-1)
            fork(tip, angle: angle+turn-split, length: length*0.78, level: level-1)
        }
        for i in 0..<7 {
            let a = Double.pi*0.5 + Double(i-3)*0.267
            fork(CGPoint(x:0,y:-162), angle:a, length: i == 0 || i == 6 ? 63 : 86, level:8)
        }
    }

    func shell() {
        let spiral: (Double) -> Double = { a in 212*exp((a-20)*0.181) }
        g.translateBy(x: -16, y: 26)
        g.rotate(by: -0.96)
        for i in 1...63 {
            let a = Double(i)*20/63
            let r = spiral(a)
            for k in 0...12 {
                let v = Double(k)/12
                curve(24, 1 + r/140, k == 0 ? edge : ink, k == 0 ? 1 : 0.57) { t in
                    let start = a - (20.0/63)*v
                    let theta = start + 0.3*sin(t*Double.pi)
                    return self.polar(theta, self.interpolate(spiral(start-self.tau), spiral(start), t))
                }
            }
        }
        curve(410, 2.8, edge, 0.86) { t in self.polar(t*20, spiral(t*20)) }
    }

    private func interpolate(_ start: Double, _ end: Double, _ amount: Double) -> Double {
        start + (end-start)*amount
    }
}
