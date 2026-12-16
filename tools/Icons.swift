// Draw the three application marks with macOS frameworks at each icon size.
// The artwork lives in source so building does not require an asset service.
import AppKit

func color(_ rgb: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(red: CGFloat(rgb >> 16)/255, green: CGFloat((rgb >> 8) & 255)/255,
            blue: CGFloat(rgb & 255)/255, alpha: alpha)
}
func gradient(_ values: [Int]) -> CGGradient {
    CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: values.map { color($0) } as CFArray, locations: nil)!
}
func wash(_ g: CGContext, _ colors: [Int], from: CGPoint, to: CGPoint) {
    g.drawLinearGradient(gradient(colors), start: from, end: to, options: [.drawsBeforeStartLocation,.drawsAfterEndLocation])
}
func stroke(_ g: CGContext, _ path: CGPath, width: CGFloat, tint: CGColor) {
    g.addPath(path)
    g.setLineWidth(width)
    g.setStrokeColor(tint)
    g.strokePath()
}
func circle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat) -> CGPath {
    CGPath(ellipseIn: CGRect(x: x-r, y: y-r, width: 2*r, height: 2*r), transform: nil)
}
func wave(_ height: CGFloat) -> CGPath {
    let p = CGMutablePath()
    p.move(to: CGPoint(x: 192, y: height-47))
    p.addCurve(to: CGPoint(x: 512,y:height), control1: CGPoint(x: 315,y:height+144),control2: CGPoint(x: 412,y:height+85))
    p.addCurve(to: CGPoint(x: 832,y:height+47), control1: CGPoint(x: 619,y:height-90),control2: CGPoint(x: 738,y:height-107))
    return p
}
func draw(_ g: CGContext, _ name: String) {
    let density = CGFloat(g.width) / 1024
    let base = CGPath(roundedRect: CGRect(x: 100,y:100,width:824,height:824),cornerWidth:182,cornerHeight:182,transform:nil)
    g.saveGState()
    g.setShadow(offset: CGSize(width:0,height:-15*density), blur: 25*density, color: color(0x0b0a18,0.32))
    g.addPath(base)
    g.fillPath()
    g.restoreGState()
    g.addPath(base)
    g.clip()
    let a = CGPoint(x: 147,y:890), b = CGPoint(x: 884,y:115)
    g.setLineCap(.round)
    if name == "glasswave" {
        wash(g,[0x66fcf8,0x047cff,0x763fff,0xfb4fba],from:a,to:b)
        for (i,h) in [670,512,354].enumerated() {
            g.saveGState()
            g.setShadow(offset: CGSize(width:1,height:-18*density),blur:32*density,color:color(0x161669,0.34))
            stroke(g,wave(CGFloat(h)),width:96,tint:color(0xffffff,[0.98,0.82,0.58][i]))
            g.restoreGState()
        }
    } else if name == "lumen" {
        wash(g,[0x331149,0x130f28,0x300a28],from:a,to:b)
        for i in 0...34 {
            let t = CGFloat(i)/34
            let p = CGMutablePath()
            p.move(to: CGPoint(x:37,y:120+284*t))
            p.addCurve(to: CGPoint(x:510,y:390+233*t), control1: CGPoint(x:260,y:994-390*t),control2: CGPoint(x:370,y:516+420*t))
            p.addCurve(to: CGPoint(x:1012,y:948-352*t),control1: CGPoint(x:746,y:67+92*t),control2: CGPoint(x:801,y:846-275*t))
            g.saveGState()
            g.setShadow(offset:.zero,blur:72*density,color:color(0xef4167,0.32))
            stroke(g,p,width:12,tint:color(0xff247e,0.32))
            g.restoreGState()
            g.saveGState()
            g.addPath(p)
            g.setLineWidth(i % 17 == 0 ? 14 : 5)
            g.replacePathWithStrokedPath()
            g.clip()
            wash(g,[0x8043ff,0xfe53d5,0xff663b,0xffef94],
                 from:CGPoint(x:105,y:320),to:CGPoint(x:925,y:730))
            g.restoreGState()
        }
    } else {
        wash(g,[0x123656,0x09162c,0x0f1020],from:a,to:b)
        g.saveGState()
        g.translateBy(x:512,y:512)
        g.rotate(by:0.44)
        let sphere = circle(0,0,252)
        let orbit = CGPath(ellipseIn:CGRect(x:-400,y:-110,width:800,height:220),transform:nil)
        stroke(g,orbit,width:25,tint:color(0x81edfc))
        g.saveGState()
        g.setShadow(offset:.zero,blur:50*density,color:color(0x29baff,0.85))
        g.addPath(sphere);g.fillPath()
        g.restoreGState()
        g.saveGState()
        g.addPath(sphere);g.clip()
        wash(g,[0x7bffff,0x0aadeb,0x0846a0],from:CGPoint(x:-88,y:230),to:CGPoint(x:48,y:-248))
        stroke(g,sphere,width:17,tint:color(0x92fafa,0.5))
        g.restoreGState()
        g.saveGState()
        g.clip(to:CGRect(x:-440,y:-280,width:880,height:280))
        stroke(g,orbit,width:29,tint:color(0xffffff))
        g.restoreGState()
        g.addPath(circle(314,68,56));g.setFillColor(color(0xffbb49));g.fillPath()
        g.restoreGState()
    }
    stroke(g,base,width:14,tint:color(0xffffff,0.21))
}

for name in CommandLine.arguments.dropFirst() {
    let folder = URL(fileURLWithPath: ".build/" + name + ".iconset")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for size in [16,32,128,256,512] {
        for scale in [1,2] {
            let n = size*scale
            let g = CGContext(data:nil,width:n,height:n,bitsPerComponent:8,bytesPerRow:n*4,
                              space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            g.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
            draw(g,name)
            let data = NSBitmapImageRep(cgImage:g.makeImage()!).representation(using:.png,properties:[:])!
            let filename = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
            try data.write(to:folder.appendingPathComponent(filename))
        }
    }
}
