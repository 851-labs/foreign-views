import SwiftUI

extension Props {
    #if !FV_OMIT_TEXT || !FV_OMIT_SYMBOL
    var fontWeight: Font.Weight {
        switch weight {
        case "thin": .thin
        case "light": .light
        case "medium": .medium
        case "semibold": .semibold
        case "bold": .bold
        case "heavy": .heavy
        case "black": .black
        default: .regular
        }
    }
    #endif

    #if !FV_OMIT_BUTTON || !FV_OMIT_ACTION || !FV_OMIT_NAVIGATION
    // Keyboard equivalents belong to their controls, so visibility and disabled
    // state are honored by SwiftUI. No application-wide key monitor is needed.
    var keyboardShortcut: KeyboardShortcut? {
        guard let shortcut else { return nil }
        var parts = shortcut.lowercased().components(separatedBy: "+")
            .map { $0.trimmingCharacters(in: .whitespaces) }
        guard let name = parts.popLast(), !name.isEmpty else { return nil }
        var modifiers: EventModifiers = []
        for part in parts {
            switch part {
            case "cmd", "command": modifiers.insert(.command)
            case "shift": modifiers.insert(.shift)
            case "ctrl", "control": modifiers.insert(.control)
            case "alt", "opt", "option": modifiers.insert(.option)
            default: return nil
            }
        }
        let key: KeyEquivalent
        switch name {
        case "return", "enter": key = .return
        case "escape", "esc": key = .escape
        case "space": key = .space
        case "tab": key = .tab
        case "delete", "backspace": key = .delete
        case "forwarddelete": key = .deleteForward
        case "up": key = .upArrow
        case "down": key = .downArrow
        case "left": key = .leftArrow
        case "right": key = .rightArrow
        case "home": key = .home
        case "end": key = .end
        case "pageup": key = .pageUp
        case "pagedown": key = .pageDown
        case "plus": key = "+"
        default:
            guard name.count == 1, let character = name.first else { return nil }
            key = KeyEquivalent(character)
        }
        return KeyboardShortcut(key, modifiers: modifiers)
    }
    #endif
}

#if !FV_OMIT_FIELD
struct NativeField: View {
    let element: Element
    @FocusState private var focused: Bool

    var body: some View {
        let p = element.props
        let text = element.binding(\.text, fallback: "")
        Group {
            if p.multiline == true {
                TextEditor(text: text)
                    .scrollContentBackground(.hidden)
                    .overlay(alignment: .topLeading) {
                        if text.wrappedValue.isEmpty, let label = p.label {
                            Text(verbatim: label)
                                .foregroundStyle(.placeholder)
                                .padding(.leading, 5)
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
                        }
                    }
                    .accessibilityLabel(p.label ?? "")
            } else {
                let field = TextField(p.label ?? "", text: text)
                    .onSubmit {
                        focused = false
                        element.emit(.submit)
                    }
                if p.variant == "rounded" { field.textFieldStyle(.roundedBorder) }
                else { field.textFieldStyle(.plain) }
            }
        }
        .font(p.size.map { Font.system(size: $0) })
        .focused($focused)
        .onChange(of: p.focusToken, initial: true) { _, next in
            // An edit echoes only the text. A new positive token can request
            // focus again after clicking away without replacing the editor.
            if let next { focused = next > 0 }
        }
    }
}
#endif

#if !FV_OMIT_SCROLL
struct NativeScroll: View {
    let element: Element
    @State private var position = ScrollPosition(edge: .bottom)

    private var children: some View {
        ForEach(element.children) { child in NativeView(element: child) }
    }

    var body: some View {
        let p = element.props
        let alignment: HorizontalAlignment =
            p.align == "leading" ? .leading : p.align == "trailing" ? .trailing : .center
        let scroll = ScrollView(.vertical, showsIndicators: p.indicator ?? true) {
            if p.lazy == false {
                VStack(alignment: alignment, spacing: p.spacing) { children }
            } else {
                LazyVStack(alignment: alignment, spacing: p.spacing) { children }
            }
        }
        if let token = p.scrollToEnd {
            scroll
                .defaultScrollAnchor(.bottom, for: .initialOffset)
                .defaultScrollAnchor(.bottom, for: .sizeChanges)
                .scrollPosition($position)
                .onChange(of: token) { position.scrollTo(edge: .bottom) }
        } else {
            scroll
        }
    }
}
#endif

#if !FV_OMIT_ACTION
struct NativeAction: View {
    let element: Element
    let vertical: VerticalAlignment

    var body: some View {
        let p = element.props
        #if !FV_OMIT_MENU
        let menu = element.children.first { $0.kind == .menu && $0.props.variant == "context" }
        #endif
        let button = Button { element.emit(.press) } label: {
            HStack(alignment: vertical, spacing: p.spacing) {
                ForEach(element.children) { child in
                    #if !FV_OMIT_MENU
                    if child !== menu { NativeView(element: child) }
                    #else
                    NativeView(element: child)
                    #endif
                }
            }
            .padding(p.contentInsets)
            .frame(maxWidth: p.fill == true ? .infinity : nil)
            .frame(width: p.width, height: p.height)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(p.label ?? "")
        .accessibilityAddTraits(p.selected == true ? .isSelected : [])
        .keyboardShortcut(p.keyboardShortcut)
        #if !FV_OMIT_MENU
        if let menu, menu.props.hidden != true, menu.props.disabled != true {
            button.contextMenu { MenuItems(element: menu) }
        } else { button }
        #else
        button
        #endif
    }
}
#endif

#if !FV_OMIT_BUTTON || !FV_OMIT_MENU
private struct CommandLabel: View {
    let p: Props

    var body: some View {
        Group {
            if let icon = p.icon {
                Image(systemName: icon)
                    .font(.system(size: p.symbolSize ?? 13, weight: .medium))
                    .symbolEffect(.bounce, value: p.bounce)
            } else {
                Text(verbatim: p.label ?? "")
            }
        }
        .frame(width: p.width, height: p.height)
        .contentShape(Rectangle())
    }
}
#endif

// Resolve the key window when the user acts. It may have changed since
// SwiftUI created the button or installed the mesh's tap gesture.
@MainActor struct EndEditing {
    var window: () -> NSWindow? = { NSApp.keyWindow }
    func perform() { window()?.makeFirstResponder(nil) }
}

#if !FV_OMIT_BUTTON
struct NativeButton: View {
    let element: Element
    var endEditing = EndEditing()

    var body: some View {
        let p = element.props
        let button = Button {
            endEditing.perform()
            element.emit(.press)
        } label: { CommandLabel(p: p) }
        .buttonBorderShape(.capsule)
        .controlSize(p.large == true ? .large : .regular)
        .accessibilityLabel(p.label ?? "")
        .accessibilityAddTraits(p.selected == true ? .isSelected : [])
        .help(p.help ?? p.label ?? "")
        .keyboardShortcut(p.keyboardShortcut)
        if p.variant == "plain" { button.buttonStyle(.plain) }
        else if p.variant == "borderless" { button.buttonStyle(.borderless) }
        else if p.prominent == true { button.buttonStyle(.glassProminent).tint(p.tint.map(Color.init(rgb:)) ?? .blue) }
        else { button.buttonStyle(.glass) }
    }
}
#endif

#if !FV_OMIT_MENU
struct NativeMenu: View {
    let element: Element

    var body: some View {
        let p = element.props
        let menu = Menu {
            MenuItems(element: element)
        } label: { CommandLabel(p: p).lineLimit(1) }
        .menuIndicator(p.icon == nil ? .automatic : .hidden)
        .buttonBorderShape(.capsule)
        .controlSize(p.large == true ? .large : .regular)
        .accessibilityLabel(p.label ?? "")
        if p.variant == "plain" { menu.menuStyle(.button).buttonStyle(.plain) }
        else if p.variant == "borderless" { menu.menuStyle(.borderlessButton) }
        else if p.prominent == true {
            menu.menuStyle(.button).buttonStyle(.glassProminent).tint(p.tint.map(Color.init(rgb:)) ?? .blue)
        } else { menu.menuStyle(.button).buttonStyle(.glass) }
    }
}

// Menus use native command content, without the surrounding layout and glass
// modifiers of the same components on the main surface.
struct MenuItems: View {
    let element: Element
    var body: some View {
        ForEach(element.children) { child in
            let p = child.props
            if p.hidden != true {
                switch child.kind {
                #if !FV_OMIT_DIVIDER
                case .divider: Divider()
                #endif
                case .menu:
                    Menu { MenuItems(element: child) } label: { label(p) }
                        .disabled(p.disabled == true)
                #if !FV_OMIT_BUTTON
                case .button:
                    Group {
                        if let selected = p.selected {
                            Toggle(isOn: Binding(get: { selected }, set: { _ in child.emit(.press) })) {
                                label(p)
                            }
                        } else {
                            Button { child.emit(.press) } label: { label(p) }
                        }
                    }
                    .keyboardShortcut(p.keyboardShortcut)
                    .disabled(p.disabled == true)
                #endif
                default: EmptyView()
                }
            }
        }
    }

    @ViewBuilder private func label(_ p: Props) -> some View {
        if let icon = p.icon { Label(p.label ?? "", systemImage: icon) }
        else { Text(verbatim: p.label ?? "") }
    }
}
#endif
