import SwiftUI

struct NativeView: View {
    let element: Element
    private var p: Props { element.props }

    var body: some View {
        content.modifier(Style(props: p, isButton: element.kind == .button))
    }

    // AnyView terminates the recursive generic type at the child boundary.
    private var children: some View {
        ForEach(element.children) { child in AnyView(NativeView(element: child)) }
    }

    @ViewBuilder private var content: some View {
        switch element.kind {
        case .vstack:
            VStack(alignment: p.align == "leading" ? .leading : .center, spacing: p.spacing) { children }
        case .hstack:
            HStack(spacing: p.spacing) { children }
                .animation(.spring(duration: 0.35), value: element.children.count)
        case .zstack:
            ZStack { children }
        case .spacer:
            Spacer(minLength: 0)
        case .text:
            let value = p.text ?? ""
            let font = Font.system(size: p.size ?? 13, weight: p.weight == "bold" ? .bold : p.weight == "medium" ? .medium : .regular,
                                   design: p.rounded == true ? .rounded : .default)
            Text(verbatim: value)
                .font(p.digits == true ? font.monospacedDigit() : font)
                .lineLimit(p.singleLine == true ? 1 : nil)
                .minimumScaleFactor(p.numeric == true ? 0.38 : 1)
                .contentTransition(p.numeric == true ? .numericText(value: Double(value) ?? 0) : .identity)
                .animation(p.numeric == true ? .snappy(duration: 0.22) : nil, value: value)
        case .symbol:
            Image(systemName: p.icon ?? "")
        case .button:
            let button = Button {
                NSApp.keyWindow?.makeFirstResponder(nil)
                element.emit("press")
            } label: {
                if let icon = p.icon {
                    Image(systemName: icon)
                        .symbolEffect(.bounce, value: p.bounce)
                        .frame(width: p.width, height: p.height)
                } else {
                    Text(p.label ?? "")
                }
            }
            .buttonBorderShape(.capsule)
            .controlSize(p.large == true ? .large : .regular)
            .accessibilityLabel(p.label ?? "")
            .help(p.label ?? "")
            if p.prominent == true { button.buttonStyle(.glassProminent).tint(.blue) }
            else { button.buttonStyle(.glass) }
        case .field:
            TextField(p.label ?? "", text: element.binding(\.text, fallback: ""))
                .textFieldStyle(.plain)
                .onSubmit {
                    NSApp.keyWindow?.makeFirstResponder(nil)
                    element.emit("submit")
                }
        case .toggle:
            Toggle(p.label ?? "", isOn: element.binding(\.checked, fallback: false))
                .toggleStyle(.switch).tint(.blue).fixedSize()
        case .slider:
            Slider(value: element.binding(\.value, fallback: 0), in: (p.min ?? 0)...(p.max ?? 1)) {
                Text(p.label ?? "")
            }.labelsHidden().tint(.blue)
        case .mesh:
            AnimatedMesh(props: p).onTapGesture { NSApp.keyWindow?.makeFirstResponder(nil) }
        case .web:
            LocalWebView(html: p.html ?? "")
        }
    }
}

private struct Style: ViewModifier {
    let props: Props
    let isButton: Bool

    func body(content: Content) -> some View {
        let p = props
        let framed = content
            .foregroundStyle(p.secondary == true ? AnyShapeStyle(.secondary) : AnyShapeStyle(.primary))
            .padding(.horizontal, p.insetX ?? 0)
            .padding(.top, p.top ?? 0)
            .padding(.bottom, p.bottom ?? 0)
            .frame(maxWidth: p.fill == true ? .infinity : nil)
            .frame(width: isButton ? nil : p.width, height: isButton ? nil : p.height)
            .opacity(p.opacity ?? 1)
            .animation(p.fade.map { .easeInOut(duration: $0) }, value: p.opacity)
            .transition(p.transition == true ? .scale(scale: 0.6, anchor: .leading).combined(with: .opacity) : .identity)
        Group {
            switch p.glass {
            case .capsule: framed.glassEffect(in: .capsule)
            case .rect(let radius): framed.glassEffect(in: .rect(cornerRadius: radius))
            case nil: framed
            }
        }
    }
}

private struct AnimatedMesh: View {
    let props: Props
    @State private var start = Date()

    var body: some View {
        if let coordinates = props.coordinates, let colors = props.colors, let width = props.columns,
           width > 1, colors.count >= 2 * width, colors.count % width == 0, coordinates.count == colors.count * 2 {
            let palette = colors.map { value in
                Color(red: Double(value >> 16)/255, green: Double((value >> 8) & 255)/255,
                      blue: Double(value & 255)/255)
            }
            TimelineView(.animation(minimumInterval: 1/60)) { context in
                let t = Float(context.date.timeIntervalSince(start))
                let points = colors.indices.map { i in SIMD2(coordinates[2*i].at(t), coordinates[2*i+1].at(t)) }
                MeshGradient(width: width, height: colors.count / width, points: points, colors: palette)
            }
        }
    }
}
