import ForeignViewsModules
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
            #if FOREIGN_VIEWS_ACCESSIBILITY_TESTING
            .environment(\.accessibilityEnabled, true)
            #endif
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay(alignment: .bottom) {
                if !notice.message.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Label("Foreign Views", systemImage: "exclamationmark.triangle.fill").bold()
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

#if DEBUG
private struct MeasureFrame: ViewModifier {
    let element: Element
    func body(content: Content) -> some View {
        content.onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { rect in
            element.measuredFrame = rect
        }.onDisappear { element.measuredFrame = nil }
    }
}
#endif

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
            let styled = content.modifier(Style(props: p, kind: element.kind))
                #if !FV_OMIT_SPACER
                .layoutPriority(element.kind == .spacer ? -1 : 0)
                #endif
            #if DEBUG
            if element.inspecting {
                // Measuring a Spacer directly can change the stack's layout.
                // Its background receives the final size without bidding for space.
                if element.kind == .spacer {
                    styled.background { Color.clear.modifier(MeasureFrame(element: element)) }
                } else { styled.modifier(MeasureFrame(element: element)) }
            } else { styled }
            #else
            styled
            #endif
        }
    }

    private var children: some View {
        ForEach(element.children) { child in NativeView(element: child) }
    }

    @ViewBuilder private var content: some View {
        switch element.kind {
        case .root, .zstack:
            ZStack(alignment: Alignment(horizontal: horizontal, vertical: vertical)) { children }
        #if !FV_OMIT_VSTACK
        case .vstack:
            VStack(alignment: horizontal, spacing: p.spacing) { children }
        #endif
        #if !FV_OMIT_HSTACK
        case .hstack:
            HStack(alignment: vertical, spacing: p.spacing) { children }
                .animation(p.transition == true ? .spring(duration: 0.35) : nil, value: element.children.count)
        #endif
        #if !FV_OMIT_LIST
        case .list:
            FixedRows(element: element, props: p)
        #endif
        #if !FV_OMIT_SCROLL
        case .scroll:
            NativeScroll(element: element)
        #endif
        #if !FV_OMIT_ACTION
        case .action:
            NativeAction(element: element, vertical: vertical)
        #endif
        #if !FV_OMIT_DIVIDER
        case .divider:
            if p.vertical == true { Rectangle().fill(.quaternary).frame(width: 1) }
            else { Divider() }
        #endif
        #if !FV_OMIT_SPACER
        case .spacer:
            Spacer(minLength: 0)
        #endif
        #if !FV_OMIT_TEXT
        case .text:
            StyledText(p: p)
        #endif
        #if !FV_OMIT_SYMBOL
        case .symbol:
            Image(systemName: p.icon ?? "").font(.system(size: p.symbolSize ?? 13, weight: p.fontWeight))
        #endif
        #if !FV_OMIT_IMAGE
        case .image:
            EmbeddedImage(source: p.source ?? "", fill: p.fit == "fill", label: p.accessible)
        #endif
        #if !FV_OMIT_MENU
        case .menu:
            NativeMenu(element: element)
        #endif
        #if !FV_OMIT_BUTTON
        case .button:
            NativeButton(element: element)
        #endif
        #if !FV_OMIT_FIELD
        case .field:
            NativeField(element: element)
        #endif
        #if !FV_OMIT_TOGGLE
        case .toggle:
            Toggle(p.label ?? "", isOn: element.binding(\.checked, fallback: false))
                .toggleStyle(.switch).tint(p.tint.map(Color.init(rgb:)) ?? .blue).fixedSize()
        #endif
        #if !FV_OMIT_SLIDER
        case .slider:
            Slider(value: element.binding(\.value, fallback: 0), in: (p.min ?? 0)...(p.max ?? 1)) {
                Text(p.label ?? "")
            }.labelsHidden().tint(p.tint.map(Color.init(rgb:)) ?? .blue)
        #endif
        #if !FV_OMIT_GRADIENT
        case .gradient:
            LinearGradient(colors: (p.colors ?? []).map(Color.init(rgb:)),
                           startPoint: p.vertical == true ? .top : .leading,
                           endPoint: p.vertical == true ? .bottom : .trailing)
        #endif
        #if !FV_OMIT_MESH
        case .mesh:
            AnimatedMesh(props: p).onTapGesture { NSApp.keyWindow?.makeFirstResponder(nil) }
        #endif
        #if !FV_OMIT_NAVIGATION
        case .splitView:
            ControllerIsland(element: element).id(element.id)
        #endif
        case .native:
            if case let .swiftUI(render) = element.recipe?.implementation {
                render(NativeContext(element), NativeChildren(items: element.children.map { child in
                    .init(id: child.id, content: AnyView(NativeView(element: child)))
                }))
            } else if element.recipe?.isController == true || element.recipe?.acceptsChildren == true {
                ControllerIsland(element: element).id(element.id)
            } else {
                NativeIsland(element: element).id(element.id)
            }
        #if !FV_OMIT_WEB
        case .web:
            LocalWebView(element: element, props: p)
        #endif
        #if !FV_OMIT_METAL
        case .metal:
            MetalSurface(element: element, props: p)
        #endif
        // The controller consumes window declarations. Keep the full debug
        // switch exhaustive. Release packets reject omitted kinds before rendering.
        #if DEBUG
        case .splitPane, .sidebar, .sidebarSection, .sidebarItem, .sidebarFooter, .toolbar, .toolbarGroup:
            EmptyView()
        #else
        default: EmptyView()
        #endif
        }
    }
}

#if !FV_OMIT_TEXT
private struct StyledText: View {
    let p: Props
    var body: some View {
        let value = p.text ?? ""
        let design: Font.Design = p.mono == true ? .monospaced : p.rounded == true ? .rounded : .default
        let font = Font.system(size: p.size ?? 13, weight: p.fontWeight, design: design)
        let text = Text(verbatim: value)
            .font(p.digits == true ? font.monospacedDigit() : font)
            .italic(p.italic == true)
            .tracking(p.tracking ?? 0)
            .lineHeight(p.lineHeight.flatMap { $0 > 0 ? .exact(points: $0) : nil })
            .lineSpacing(p.lineSpacing ?? 0)
            .multilineTextAlignment(p.textAlign == "center" ? .center : p.textAlign == "trailing" ? .trailing : .leading)
            .lineLimit(p.singleLine == true ? 1 : p.lineLimit)
            .minimumScaleFactor(p.scale ?? (p.numeric == true ? 0.38 : 1))
            .contentTransition(p.numeric == true ? .numericText(value: Double(value) ?? 0) : .identity)
            .animation(p.numeric == true ? .snappy(duration: 0.22) : nil, value: value)
        if p.selectable == true { text.textSelection(.enabled) }
        else { text }
    }
}
#endif

extension Props {
    var contentInsets: EdgeInsets {
        EdgeInsets(top: top ?? 0, leading: leading ?? insetX ?? 0,
                   bottom: bottom ?? 0, trailing: trailing ?? insetX ?? 0)
    }
}

private struct Style: ViewModifier {
    let props: Props
    let kind: Kind

    func body(content: Content) -> some View {
        let p = props
        let action = kind == .action
        let sized = kind == .button || kind == .menu || action
        let alignment = Alignment(
            horizontal: p.align == "leading" ? .leading : p.align == "trailing" ? .trailing : .center,
            vertical: p.alignY == "top" ? .top : p.alignY == "bottom" ? .bottom : .center)
        // Actions pad their hit target inside the button. Keep these branches
        // tied to the immutable kind so changing an inset preserves focus.
        let padded = Group {
            if action { content }
            else { content.padding(p.contentInsets) }
        }
        .frame(minWidth: p.minWidth, maxWidth: p.fill == true ? .infinity : p.maxWidth,
               minHeight: p.minHeight, maxHeight: p.grow == true ? .infinity : p.maxHeight,
               alignment: alignment)
        let frame = Group {
            if sized { padded }
            else { padded.frame(width: p.width, height: p.height, alignment: alignment) }
        }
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
            .background {
                if let material = p.material {
                    VisualMaterial(name: material).allowsHitTesting(false).accessibilityHidden(true)
                }
                if let bg = p.background, p.tail == nil {
                    shape.fill(Color(rgb: bg).opacity(p.backgroundOpacity ?? 1))
                }
            }
            .overlay {
                if let border = p.border, p.tail == nil {
                    shape.strokeBorder(Color(rgb: border), lineWidth: 1)
                }
            }
        let clipped = Group {
            if p.radius != nil { painted.clipShape(shape) }
            else if kind == .image { painted.clipped() }
            else { painted }
        }
        let colored = Group {
            if let color = p.color { clipped.foregroundStyle(Color(rgb: color)) }
            else if p.secondary == true { clipped.foregroundStyle(.secondary) }
            else { clipped }
        }
        let finished = colored
            .background {
                if let tail = p.tail {
                    let bubble = MessageBubble(radius: p.radius ?? 16, leading: tail == "leading")
                    if let bg = p.background { bubble.fill(Color(rgb: bg).opacity(p.backgroundOpacity ?? 1)) }
                    if let border = p.border { bubble.stroke(Color(rgb: border), lineWidth: 1) }
                }
            }
            .disabled(p.disabled == true)
            .modifier(NativeMotion(p: p))
            .transition(p.transition == true ? .scale(scale: 0.6, anchor: .leading).combined(with: .opacity) : .identity)
        let labelled = Group {
            if p.accessibilityGroup == true { finished.accessibilityElement(children: .contain) }
            else { finished }
        }
        .accessibilityLabel(Text(verbatim: p.accessible ?? ""), isEnabled: p.accessible != nil)
        .accessibilityHidden(p.accessibilityHidden == true, isEnabled: p.accessibilityHidden != nil)
        if let help = p.help, kind != .button { labelled.help(help) }
        else { labelled }
    }
}

#if !FV_OMIT_MESH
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
#endif
