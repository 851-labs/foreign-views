import SwiftUI

extension Color {
    init(rgb: Int) {
        self.init(red: Double((rgb >> 16) & 255) / 255, green: Double((rgb >> 8) & 255) / 255,
                  blue: Double(rgb & 255) / 255)
    }
}

@MainActor @Observable final class Notice { var message = "" }

struct SceneHost: View {
    let root: Element
    let notice: Notice
    var body: some View {
        NativeView(element: root)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay(alignment: .bottom) {
                if !notice.message.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Label("Glasswave", systemImage: "exclamationmark.triangle.fill").bold()
                            Spacer()
                            Button("Dismiss") { notice.message = "" }
                        }
                        Text(verbatim: notice.message).font(.system(size: 11, design: .monospaced))
                            .lineLimit(12).textSelection(.enabled)
                    }
                    .foregroundStyle(.white).padding(14)
                    .background(.black.opacity(0.91), in: RoundedRectangle(cornerRadius: 16))
                    .padding(14)
                }
            }
            .ignoresSafeArea()
    }
}

struct NativeView: View {
    let element: Element
    private var p: Props { element.props }
    private var horizontal: HorizontalAlignment {
        p.align == "leading" ? .leading : p.align == "trailing" ? .trailing : .center
    }
    private var vertical: VerticalAlignment {
        p.alignY == "top" ? .top : p.alignY == "bottom" ? .bottom : .center
    }
    var body: some View {
        if p.hidden != true {
            content.modifier(Style(props: p, kind: element.kind))
                .layoutPriority(element.kind == .spacer ? -1 : 0)
        }
    }

    private var children: some View {
        ForEach(element.children) { child in NativeView(element: child) }
    }

    @ViewBuilder private var content: some View {
        switch element.kind {
        case .root, .zstack:
            ZStack(alignment: Alignment(horizontal: horizontal, vertical: vertical)) { children }
        case .vstack:
            VStack(alignment: horizontal, spacing: p.spacing) { children }
        case .hstack:
            HStack(alignment: vertical, spacing: p.spacing) { children }
                .animation(p.transition == true ? .spring(duration: 0.35) : nil, value: element.children.count)
        case .list:
            FixedRows(element: element, props: p)
        case .scroll:
            ScrollView(.vertical, showsIndicators: p.indicator ?? true) {
                if p.lazy == false {
                    VStack(alignment: horizontal, spacing: p.spacing) { children }
                } else {
                    LazyVStack(alignment: horizontal, spacing: p.spacing) { children }
                }
            }
        case .action:
            Button { element.emit(.press) } label: {
                HStack(alignment: vertical, spacing: p.spacing) { children }
                    .padding(.leading, p.leading ?? p.insetX ?? 0)
                    .padding(.trailing, p.trailing ?? p.insetX ?? 0)
                    .padding(.top, p.top ?? 0)
                    .padding(.bottom, p.bottom ?? 0)
                    .frame(maxWidth: p.fill == true ? .infinity : nil)
                    .frame(width: p.width, height: p.height)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(p.label ?? "")
            .accessibilityAddTraits(p.selected == true ? .isSelected : [])
        case .divider:
            if p.vertical == true { Rectangle().fill(.quaternary).frame(width: 1) }
            else { Divider() }
        case .spacer:
            Spacer(minLength: 0)
        case .text:
            StyledText(p: p)
        case .symbol:
            Image(systemName: p.icon ?? "").font(.system(size: p.symbolSize ?? 13))
        case .button:
            NativeButton(element: element)
        case .field:
            let field = TextField(p.label ?? "", text: element.binding(\.text, fallback: ""))
                .onSubmit {
                    NSApp.keyWindow?.makeFirstResponder(nil)
                    element.emit(.submit)
                }
            if p.variant == "rounded" { field.textFieldStyle(.roundedBorder) }
            else { field.textFieldStyle(.plain) }
        case .toggle:
            Toggle(p.label ?? "", isOn: element.binding(\.checked, fallback: false))
                .toggleStyle(.switch).tint(p.tint.map(Color.init(rgb:)) ?? .blue).fixedSize()
        case .slider:
            Slider(value: element.binding(\.value, fallback: 0), in: (p.min ?? 0)...(p.max ?? 1)) {
                Text(p.label ?? "")
            }.labelsHidden().tint(p.tint.map(Color.init(rgb:)) ?? .blue)
        case .gradient:
            LinearGradient(colors: (p.colors ?? []).map(Color.init(rgb:)),
                           startPoint: p.vertical == true ? .top : .leading,
                           endPoint: p.vertical == true ? .bottom : .trailing)
        case .mesh:
            AnimatedMesh(props: p).onTapGesture { NSApp.keyWindow?.makeFirstResponder(nil) }
        case .web:
            LocalWebView(element: element, props: p)
        case .metal:
            MetalSurface(element: element, props: p)
        }
    }
}

private struct StyledText: View {
    let p: Props
    private var weight: Font.Weight {
        switch p.weight {
        case "medium": .medium
        case "semibold": .semibold
        case "bold": .bold
        case "heavy": .heavy
        case "light": .light
        default: .regular
        }
    }
    var body: some View {
        let value = p.text ?? ""
        let design: Font.Design = p.mono == true ? .monospaced : p.rounded == true ? .rounded : .default
        let font = Font.system(size: p.size ?? 13, weight: weight, design: design)
        let text = Text(verbatim: value)
            .font(p.digits == true ? font.monospacedDigit() : font)
            .italic(p.italic == true)
            .tracking(p.tracking ?? 0)
            .lineLimit(p.singleLine == true ? 1 : p.lineLimit)
            .minimumScaleFactor(p.scale ?? (p.numeric == true ? 0.38 : 1))
            .contentTransition(p.numeric == true ? .numericText(value: Double(value) ?? 0) : .identity)
            .animation(p.numeric == true ? .snappy(duration: 0.22) : nil, value: value)
        if p.selectable == true { text.textSelection(.enabled) }
        else { text }
    }
}

private struct NativeButton: View {
    let element: Element
    var body: some View {
        let p = element.props
        let button = Button {
            NSApp.keyWindow?.makeFirstResponder(nil)
            element.emit(.press)
        } label: {
            if let icon = p.icon {
                Image(systemName: icon)
                    .font(.system(size: p.symbolSize ?? 13, weight: .medium))
                    .symbolEffect(.bounce, value: p.bounce)
                    .frame(width: p.width, height: p.height)
            } else {
                Text(p.label ?? "").frame(width: p.width, height: p.height)
            }
        }
        .buttonBorderShape(.capsule)
        .controlSize(p.large == true ? .large : .regular)
        .accessibilityLabel(p.label ?? "")
        .help(p.help ?? p.label ?? "")
        if p.variant == "plain" { button.buttonStyle(.plain) }
        else if p.variant == "borderless" { button.buttonStyle(.borderless) }
        else if p.prominent == true { button.buttonStyle(.glassProminent).tint(p.tint.map(Color.init(rgb:)) ?? .blue) }
        else { button.buttonStyle(.glass) }
    }
}

private struct Style: ViewModifier {
    let props: Props
    let kind: Kind

    func body(content: Content) -> some View {
        let p = props
        let action = kind == .action
        let sized = kind == .button || action
        let alignment = Alignment(
            horizontal: p.align == "leading" ? .leading : p.align == "trailing" ? .trailing : .center,
            vertical: p.alignY == "top" ? .top : p.alignY == "bottom" ? .bottom : .center)
        let frame = content
            .padding(.leading, action ? 0 : p.leading ?? p.insetX ?? 0)
            .padding(.trailing, action ? 0 : p.trailing ?? p.insetX ?? 0)
            .padding(.top, action ? 0 : p.top ?? 0)
            .padding(.bottom, action ? 0 : p.bottom ?? 0)
            .frame(minWidth: p.minWidth, maxWidth: p.fill == true ? .infinity : p.maxWidth,
                   minHeight: p.minHeight, maxHeight: p.grow == true ? .infinity : p.maxHeight,
                   alignment: alignment)
            .frame(width: sized ? nil : p.width, height: sized ? nil : p.height, alignment: alignment)
        let styled = Group {
            switch p.glass {
            case .capsule: frame.glassEffect(in: .capsule)
            case .rect(let radius): frame.glassEffect(in: .rect(cornerRadius: radius))
            case nil: frame
            }
        }
        let radius = p.radius ?? 0
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let painted = styled
            .background { if let bg = p.background { shape.fill(Color(rgb: bg)) } }
            .overlay { if let border = p.border { shape.strokeBorder(Color(rgb: border), lineWidth: 1) } }
        let clipped = Group {
            if p.radius != nil { painted.clipShape(shape) }
            else { painted }
        }
        let colored = Group {
            if let color = p.color { clipped.foregroundStyle(Color(rgb: color)) }
            else if p.secondary == true { clipped.foregroundStyle(.secondary) }
            else { clipped }
        }
        let finished = colored
            .disabled(p.disabled == true)
            .opacity(p.opacity ?? 1)
            .animation(p.fade.map { .easeInOut(duration: $0) }, value: p.opacity)
            .transition(p.transition == true ? .scale(scale: 0.6, anchor: .leading).combined(with: .opacity) : .identity)
        let labelled = Group {
            if let label = p.accessible { finished.accessibilityLabel(label) }
            else { finished }
        }
        if let help = p.help, kind != .button { labelled.help(help) }
        else { labelled }
    }
}

private struct AnimatedMesh: View {
    let props: Props
    @State private var start = Date()

    var body: some View {
        if let coordinates = props.coordinates, let colors = props.colors, let width = props.columns {
            let palette = colors.map(Color.init(rgb:))
            TimelineView(.animation(minimumInterval: 1/60)) { context in
                let t = Float(context.date.timeIntervalSince(start))
                let points = colors.indices.map { i in SIMD2(sample(i*8, t, coordinates), sample(i*8+4, t, coordinates)) }
                MeshGradient(width: width, height: colors.count / width, points: points, colors: palette)
            }
        }
    }

    private func sample(_ i: Int, _ time: Float, _ coords: [Float]) -> Float {
        coords[i] + coords[i+1] * sin(time * coords[i+2] + coords[i+3])
    }
}
