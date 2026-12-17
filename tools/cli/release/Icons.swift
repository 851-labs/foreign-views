// Draw the application marks with macOS frameworks at each icon size.
// The artwork lives in source so building does not require an asset service.
import AppKit

enum Mark: String {
    case mail, siri, pulse, pulseSolid = "pulse-solid", inspector, lumen, relay, waveform, logbook, scope, tidepool, swatchbook, folio
}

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
func rounded(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat, _ radius: CGFloat) -> CGPath {
    CGPath(roundedRect: CGRect(x: x, y: y, width: width, height: height),
           cornerWidth: radius, cornerHeight: radius, transform: nil)
}
func fill(_ g: CGContext, _ shape: CGPath, _ tint: CGColor) {
    g.addPath(shape)
    g.setFillColor(tint)
    g.fillPath()
}
func shade(_ g: CGContext, _ shape: CGPath, _ palette: [Int], from: CGPoint, to: CGPoint) {
    g.saveGState()
    g.addPath(shape)
    g.clip()
    wash(g, palette, from: from, to: to)
    g.restoreGState()
}
func halo(_ g: CGContext, _ center: CGPoint, _ radius: CGFloat, _ rgb: Int, _ alpha: CGFloat) {
    let colors = [color(rgb,alpha), color(rgb,0)] as CFArray
    let fade = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: nil)!
    g.drawRadialGradient(fade, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius, options: [])
}
func shadow(_ g: CGContext, _ shape: CGPath, _ tint: CGColor, drop: CGFloat, blur: CGFloat) {
    // Quartz shadow distances are measured in device pixels, even for a scaled context.
    let scale = CGFloat(g.width) / 1024
    g.saveGState()
    g.setShadow(offset: CGSize(width: 0, height: -drop * scale), blur: blur * scale, color: tint)
    fill(g, shape, tint)
    g.restoreGState()
}

func mail(_ g: CGContext) {
    wash(g, [0x24d2ff,0x0085ff,0x1041e8], from: CGPoint(x:390,y:916), to: CGPoint(x:585,y:112))
    halo(g, CGPoint(x:243,y:875), 500, 0xb7fffc, 0.52)
    halo(g, CGPoint(x:766,y:118), 482, 0x3f1ada, 0.45)

    // A slightly tilted envelope, with the front pocket tucked under a curved flap.
    g.saveGState()
    g.translateBy(x:512,y:512)
    g.rotate(by:0.105)
    let paper = rounded(-307,-214,614,428,55)
    shadow(g, paper, color(0x002078,0.78), drop:22, blur:42)
    fill(g, paper, color(0xd3e7ff))
    g.addPath(paper)
    g.clip()
    wash(g, [0xffffff,0xb9ddff,0xfcffff], from: CGPoint(x:-307,y:0), to: CGPoint(x:307,y:0))
    let pocket = CGMutablePath()
    pocket.move(to: CGPoint(x:-348,y:-220))
    pocket.addLine(to: CGPoint(x:-38,y:24))
    pocket.addQuadCurve(to: CGPoint(x:38,y:24), control: CGPoint(x:0,y:54))
    pocket.addLine(to: CGPoint(x:348,y:-220))
    pocket.closeSubpath()
    shadow(g,pocket,color(0x2a65c0,0.54),drop:0,blur:12)
    shade(g,pocket,[0xd8eaff,0xffffff],from:CGPoint(x:0,y:3),to:CGPoint(x:0,y:-206))
    let flap = CGMutablePath()
    flap.move(to: CGPoint(x:-360,y:246))
    flap.addLine(to: CGPoint(x:-45,y:-24))
    flap.addQuadCurve(to: CGPoint(x:45,y:-24), control: CGPoint(x:0,y:-63))
    flap.addLine(to: CGPoint(x:360,y:246))
    flap.closeSubpath()
    shadow(g,flap,color(0x1053ad,0.86),drop:12,blur:27)
    if g.width <= 64 {
        // Keep the fold legible at Finder's small list and sidebar sizes.
        stroke(g,flap,width:1700/CGFloat(g.width),tint:color(0x165aca,0.82))
    }
    shade(g,flap,[0xffffff,0xf5fbff,0xe1f2ff],from:CGPoint(x:0,y:203),to:CGPoint(x:0,y:-70))
    stroke(g,flap,width:5,tint:color(0xffffff,0.90))
    stroke(g,paper,width:10,tint:color(0xffffff,0.70))
    g.restoreGState()
}

func siri(_ g: CGContext) {
    let center = CGPoint(x:512,y:512)
    wash(g,[0x242637,0x060717,0x190d29],from:CGPoint(x:148,y:900),to:CGPoint(x:850,y:124))
    halo(g,CGPoint(x:189,y:640),435,0x006bb4,0.32)
    halo(g,CGPoint(x:788,y:322),435,0x8a165f,0.30)
    let pearl = circle(512,512,354)
    shadow(g,pearl,color(0x00000d,0.94),drop:24,blur:44)
    g.saveGState()
    g.addPath(pearl)
    g.clip()
    wash(g,[0x171f43,0x07031d,0x19072f],from:CGPoint(x:345,y:856),to:CGPoint(x:682,y:170))
    halo(g,CGPoint(x:316,y:594),278,0x00b9e6,0.37)
    halo(g,CGPoint(x:665,y:434),287,0xeb008d,0.42)

    // Each band sweeps through a family of three-lobed loops. Screen blending
    // lights up their crossings and preserves the deep color in the center.
    g.translateBy(x:center.x,y:center.y)
    g.setBlendMode(.screen)
    let bands = [[0x20ffdd,0x008aff,0xb433ff,0xff74df],
                 [0x00caff,0x335bff,0xff207d,0xff935b],
                 [0x57ffde,0x00cff9,0x965eff,0xff24c9]]
    let count = g.width < 128 ? 10 : 30
    let segments = max(144, g.width / 2)
    for (index,palette) in bands.enumerated() {
        let spectrum = gradient(palette)
        for i in 0...count {
            let t = CGFloat(i)/CGFloat(count)
            let phase = CGFloat(index)*2.1 + t*1.45
            let path = CGMutablePath()
            for step in 0..<segments {
                let angle = CGFloat(step) * 2 * .pi / CGFloat(segments)
                let radius = 163 + 78*t + 79*cos(3*angle + phase) + 19*sin(2*angle - phase)
                let point = CGPoint(x:radius*cos(angle),y:radius*sin(angle))
                if step == 0 { path.move(to:point) } else { path.addLine(to:point) }
            }
            path.closeSubpath()
            g.saveGState()
            let edge = i == 0 || i == count
            g.setAlpha(edge ? 0.93 : 0.43)
            g.addPath(path)
            g.setLineWidth((edge ? 5.5 : 2.4) * 30/CGFloat(count))
            g.replacePathWithStrokedPath()
            g.clip()
            g.drawLinearGradient(spectrum,start:CGPoint(x:-235,y:90),end:CGPoint(x:230,y:-90),
                                 options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
            g.restoreGState()
        }
    }
    g.restoreGState()
    let rim = pearl.copy(strokingWithWidth:7,lineCap:.round,lineJoin:.round,miterLimit:1)
    shade(g,rim,[0x84ffff,0x354473,0x3a2f57,0xf785cd],from:CGPoint(x:236,y:801),to:CGPoint(x:808,y:216))
}

func pulse(_ g: CGContext, solid: Bool) {
    let start = CGPoint(x:200,y:930), end = CGPoint(x:830,y:99)
    wash(g,solid ? [0x8e4eff,0x4b1fc5,0x260661] : [0x0b9ee6,0x0843b8,0x170c67],from:start,to:end)
    let accents = solid ? [0xf7caff,0xe792ff,0xc097ff] : [0xbaffff,0x4cfff4,0x39bfff]
    halo(g,CGPoint(x:244,y:857),522,accents[1],0.58)
    halo(g,CGPoint(x:831,y:202),445,0xc733fc,0.42)
    // A five-step sequencer. Both renderers share the same pattern of lit pads.
    let levels = [2,4,3,5,2]
    for (column,level) in levels.enumerated() {
        for row in 0..<5 {
            if g.width <= 32 {
                // Align the gaps between pads to physical pixels.
                let pixel = 1024/CGFloat(g.width)
                let side = 128-pixel
                let pad = rounded(CGFloat(3+2*column)*64,CGFloat(3+2*row)*64,side,side,8)
                fill(g,pad,row >= level ? color(0x0c033d,0.34) : color(row == level-1 ? 0xffffff : accents[1]))
                continue
            }
            let x = 213 + CGFloat(column)*124, y = 232 + CGFloat(row)*117
            let pad = rounded(x,y,102,92,24)
            if row >= level {
                fill(g,pad,color(0x0c033d,0.27))
                stroke(g,pad,width:3,tint:color(0xffffff,0.17))
                continue
            }
            shadow(g,pad,color(0x12034b,0.75),drop:9,blur:16)
            let palette = row == level - 1 ? [0xffffff,0xeaf5ff] : accents
            shade(g,pad,palette,from:CGPoint(x:x+16,y:y+100),to:CGPoint(x:x+86,y:y-35))
            stroke(g,pad,width:4,tint:color(0xffffff,0.52))
        }
    }
}

func inspector(_ g: CGContext) {
    wash(g,[0x31d4ba,0x00888e,0x063658],from:CGPoint(x:183,y:875),to:CGPoint(x:787,y:115))
    halo(g,CGPoint(x:224,y:876),524,0xacffda,0.58)
    halo(g,CGPoint(x:800,y:158),520,0x0b265d,0.53)
    let handle = CGMutablePath()
    handle.move(to:CGPoint(x:603,y:418))
    handle.addLine(to:CGPoint(x:766,y:255))
    let grip = handle.copy(strokingWithWidth:105,lineCap:.round,lineJoin:.round,miterLimit:1)
    shadow(g,grip,color(0x062039,0.8),drop:14,blur:29)
    shade(g,grip,[0xfffffe,0xf0fffc,0x9ce8ec],from:CGPoint(x:716,y:375),to:CGPoint(x:653,y:300))
    let rim = circle(453,573,252)
    shadow(g,rim,color(0x04334c,0.88),drop:22,blur:38)
    shade(g,rim,[0xffffff,0xecfffd,0xb6e9f3],from:CGPoint(x:393,y:805),to:CGPoint(x:550,y:340))
    let lens = circle(453,573,194)
    shade(g,lens,[0x06445d,0x057988,0x00bfb9],from:CGPoint(x:440,y:762),to:CGPoint(x:482,y:372))
    stroke(g,lens,width:8,tint:color(0x04354f,0.31))
    let branch = CGMutablePath()
    branch.move(to:CGPoint(x:363,y:500))
    branch.addLine(to:CGPoint(x:363,y:568))
    branch.addLine(to:CGPoint(x:543,y:568))
    branch.addLine(to:CGPoint(x:543,y:500))
    branch.move(to:CGPoint(x:453,y:568))
    branch.addLine(to:CGPoint(x:453,y:642))
    g.setLineJoin(.round)
    stroke(g,branch,width:max(23,900/CGFloat(g.width)),tint:color(0xd5fffc))
    for (x,y) in [(453,656),(363,496),(543,496)] {
        let node = rounded(CGFloat(x)-40,CGFloat(y)-40,80,80,22)
        fill(g,node,color(y > 500 ? 0xffffff : 0x8cffe2))
    }
}

func draw(_ g: CGContext, _ mark: Mark) {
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
    switch mark {
    case .mail: mail(g)
    case .siri: siri(g)
    case .pulse, .pulseSolid: pulse(g,solid:mark == .pulseSolid)
    case .inspector: inspector(g)
    case .swatchbook:
        wash(g,[0x32284e,0x161328],from:a,to:b)
        let bands = [[0x5038f5,0x14dcf2], [0x8c40ed,0xff8eaf], [0xc81680,0xffae37]]
        for (i, band) in bands.enumerated() {
            g.saveGState()
            g.translateBy(x: 368,y: 319)
            g.rotate(by: [0.99,0.25,-0.5][i])
            let card = rounded(-113,-110,226,604,60)
            shadow(g,card,color(0x0b0721,0.6),drop:12,blur:40)
            shade(g,card,band,from:CGPoint(x:0,y:16),to:CGPoint(x:0,y:493))
            stroke(g,card,width:7,tint:color(0xffffff,0.4))
            if i == 2 {
                for y in [104,238,372] {
                    let tile = rounded(-86,CGFloat(y)-22,172,117,22)
                    fill(g,tile,color(0xffffff,0.19))
                }
                fill(g,circle(0,0,36),color(0xffffff))
                fill(g,circle(0,0,21),color(0x302343))
            }
            g.restoreGState()
        }
    case .folio:
        wash(g, [0x0d2636, 0x146974], from: a, to: b)
        g.saveGState()
        g.translateBy(x:512, y:512)
        g.rotate(by:-0.16)
        for offset in [16, 8, 0] {
            let page = rounded(CGFloat(-262 + offset), CGFloat(-324 - offset), 526, 662, 47)
            shadow(g, page, color(0x001c26,0.43), drop:14, blur:24)
            shade(g, page, offset == 0 ? [0xff733f,0xffbaa3] : [0xc4ddd9,0xfffcdb], from:.init(x:-196,y:-300), to:.init(x:255,y:325))
        }
        let binding = rounded(-213,-323,13,658,6)
        fill(g,binding,color(0x9e2c17,0.42))
        fill(g,rounded(-199,-323,3,658,1),color(0xfff2b9,0.63))
        g.translateBy(x:32,y:0)
        for _ in 0..<12 {
            g.rotate(by:.pi/6)
            let leaf = CGMutablePath()
            leaf.move(to:.init(x:0,y:0))
            leaf.addQuadCurve(to:.init(x:0,y:176),control:.init(x:91,y:124))
            leaf.addQuadCurve(to:.init(x:0,y:0),control:.init(x:20,y:108))
            fill(g, leaf, color(0xfff9db,0.97))
        }
        fill(g,circle(0,0,37),color(0x0c5963))
        g.restoreGState()
    case .tidepool:
        wash(g, [0x9cdaeb, 0xffd99b, 0xfe8c69], from: CGPoint(x:512,y:955), to: CGPoint(x:512,y:460))
        let sun = CGPoint(x:606, y:621)
        halo(g, sun, 302, 0xffdb74, 0.85)
        fill(g, circle(sun.x, sun.y, 140), color(0xfff9d4))
        for (i, ink) in [0x27647b, 0x0aa1ae, 0x086384, 0x08354c].enumerated() {
            let path = CGMutablePath()
            for x in stride(from: 60, through: 965, by: 2) {
                let phase = Double(x)*0.0093 + Double(i)*0.76
                let p = CGPoint(x:Double(x),y:506-Double(i)*98+sin(phase)*71)
                if x == 60 { path.move(to:p) } else { path.addLine(to:p) }
            }
            path.addLine(to:CGPoint(x:965, y:60))
            path.addLine(to:CGPoint(x:60, y:60))
            fill(g, path, color(ink))
            stroke(g, path, width: i == 1 ? 17 : 7, tint: color(i == 1 ? 0xc1ffeb : 0x72dbdb, i == 1 ? 1 : 0.53))
        }
    case .scope:
        wash(g, [0x272052, 0x0b1224, 0x16152b], from: a, to: b)
        halo(g, CGPoint(x: 512, y: 512), 400, 0x4d3ef3, 0.25)
        for i in 0...6 {
            let path = CGMutablePath()
            for j in 0...480 {
                let t = 2 * Double.pi * Double(j) / 480
                let r = 245.0 + 99.0 * cos(3*t) + Double(i - 3)*14.0
                let point = CGPoint(x: 512.0 + r * sin(2*t), y: 472.0 + r * cos(2*t))
                if j == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            let rgb = [0x49fff9,0x63cbff,0x649dff,0x997aff,0xc369fb,0xf35edc,0xff83cd][i]
            stroke(g, path, width: 45, tint: color(rgb,0.13))
            stroke(g, path, width: g.width <= 128 ? 15 : 9, tint: color(rgb))
        }
    case .logbook:
        wash(g, [0x394753, 0x14212e, 0x111525], from: a, to: b)
        halo(g, CGPoint(x: 320, y: 670), 550, 0x54e8bd, 0.28)
        let paper = rounded(199, 205, 626, 618, 91)
        shadow(g, paper, color(0x051122), drop: 23, blur: 46)
        shade(g, paper, [0xf4fffb,0xd1dae8], from: a, to: b)
        for (i, ink) in [0x0ea67c,0xed9230,0xe04b5d,0x487698].enumerated() {
            let y = 694 - CGFloat(i) * 119
            fill(g, circle(323, y, 28), color(ink))
            fill(g, rounded(397, y - 21, i == 2 ? 230 : 324, 42, 20), color(0x23374b, 0.93))
        }
    case .waveform:
        wash(g, [0x202a50, 0x0b0d1b, 0x211735], from: a, to: b)
        halo(g, CGPoint(x: 320, y: 670), 385, 0x00cfff, 0.28)
        halo(g, CGPoint(x: 700, y: 350), 380, 0x9e42ff, 0.4)
        let colors = [0x62fff6, 0x4bdaff, 0x6c9fff, 0xad88ff, 0xf29aff]
        for (index, rgb) in colors.enumerated() {
            let path = CGMutablePath()
            let phase = CGFloat(index - 2) * 0.43
            for step in 0...200 {
                let t = CGFloat(step) / 200
                let wave = sin(3 * .pi * (t - 0.5) + phase)
                let point = CGPoint(x: 180 + t * 664, y: 512 - 273 * sin(.pi * t) * wave)
                if step == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            stroke(g, path, width: 52, tint: color(rgb, 0.12))
            stroke(g, path, width: 26, tint: color(rgb))
        }
    case .lumen:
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
    case .relay:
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
    guard let mark = Mark(rawValue:name) else {
        FileHandle.standardError.write(Data("Unknown icon target '\(name)'\n".utf8))
        exit(1)
    }
    let folder = URL(fileURLWithPath: ".build/" + name + ".iconset")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for size in [16,32,128,256,512] {
        for scale in [1,2] {
            let n = size*scale
            let g = CGContext(data:nil,width:n,height:n,bitsPerComponent:8,bytesPerRow:n*4,
                              space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            g.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
            draw(g,mark)
            let data = NSBitmapImageRep(cgImage:g.makeImage()!).representation(using:.png,properties:[:])!
            let filename = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
            try data.write(to:folder.appendingPathComponent(filename))
        }
    }
}
