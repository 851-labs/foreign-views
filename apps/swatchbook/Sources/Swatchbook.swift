import SwiftUI
import ForeignViewsEmbedded

@main @MainActor enum Entry {
    static func main() {
        if OffscreenHost.isRequested {
            OffscreenHost.run(size: CGSize(width: 892, height: 650)) { Studio() }
        } else {
            Swatchbook.main()
        }
    }
}

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

struct Swatchbook: App {
    @NSApplicationDelegateAdaptor private var delegate: AppDelegate
    var body: some Scene {
        Window("Swatchbook", id: "gradient") {
            Studio()
        }
        .defaultSize(width: 892, height: 650)
        .windowResizability(.contentMinSize)
        .windowToolbarStyle(.unified)
    }
}

struct Studio: View {
    @State var palette = Palette.all[0]
    @State var renderer = Renderer.appKit
    @State var direction = Direction()
    @State private var copied = false
    @State private var copyNumber = 0
    @State private var clean = false
    @State private var started = false

    var body: some View {
        VStack(spacing: 19) {
            preview
            presets
            HStack(spacing: 16) {
                Editor(renderer: renderer, title: "Start", shade: $palette.start)
                Editor(renderer: renderer, title: "End", shade: $palette.end)
            }
        }
        .padding(.horizontal, 22)
        .padding(.top, 10)
        .padding(.bottom, 22)
        .frame(minWidth: 796, minHeight: 545)
        .toolbar { toolbar }
        .task {
            guard !started else { return }
            started = true
            if !OffscreenHost.isRequested {
                NSApp.setActivationPolicy(.regular)
                NSApp.activate(ignoringOtherApps: true)
            }
            #if DEBUG
            if !OffscreenHost.isRequested, let window = NSApp.windows.first(where: { $0.contentView != nil && $0.canBecomeMain }) {
                EmbeddedDebug.snapshotIfRequested(window)
            }
            #endif
            if CommandLine.arguments.contains("--check") { await verifyEditors() }
        }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .principal) {
            Picker("Panel renderer", selection: $renderer) {
                ForEach(Renderer.allCases) { value in Text(value.title).tag(value) }
            }
            .labelsHidden()
            .pickerStyle(.segmented)
            .frame(width: 250)
            .help("Switch both editors and keep your gradient")
        }
        ToolbarItemGroup(placement: .primaryAction) {
            Button {
                withAnimation(.easeInOut(duration: 0.2)) { clean.toggle() }
            } label: {
                Label(clean ? "Show Controls" : "Hide Controls", systemImage: clean ? "eye.slash" : "eye")
            }.help("Show or hide the preview controls").keyboardShortcut("p")
            Button { reverse() } label: {
                Label("Reverse Colors", systemImage: "arrow.left.arrow.right")
            }.help("Reverse colors").keyboardShortcut("r")
        }
        ToolbarItem(placement: .primaryAction) {
            Button { copyCode() } label: {
                Label(copied ? "Copied" : "Copy SwiftUI", systemImage: copied ? "checkmark" : "doc.on.doc")
                    .labelStyle(.titleAndIcon)
            }
            .keyboardShortcut("c", modifiers: [.command, .shift])
            .help("Copy the LinearGradient source")
        }
    }

    private var preview: some View {
        LinearGradient(colors: palette.colors, startPoint: direction.start, endPoint: direction.end)
            .accessibilityHidden(true)
            .overlay(alignment: .bottom) {
                if !clean {
                    HStack(alignment: .bottom) {
                        Text(palette.name)
                            .font(.system(size: 66, weight: .medium, design: .serif).italic())
                            .tracking(-2)
                        Spacer()
                        Dial(direction: $direction)
                    }
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.18), radius: 12, y: 4)
                    .padding(.horizontal, 32)
                    .padding(.bottom, 28)
                }
            }
            .clipShape(.rect(cornerRadius: 25))
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Gradient preview")
    }

    private var presets: some View {
        HStack(spacing: 14) {
            ForEach(Array(Palette.all.enumerated()), id: \.offset) { i, preset in
                let selected = preset == palette
                Button { palette = preset } label: {
                    HStack(spacing: 8) {
                        LinearGradient(colors: preset.colors, startPoint: .leading, endPoint: .trailing)
                            .frame(width: 36, height: 26)
                            .clipShape(.rect(cornerRadius: 7))
                        Text(preset.name).font(.system(size: 13, weight: .medium)).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .contentShape(.rect(cornerRadius: 13))
                    .background(.primary.opacity(selected ? 0.09 : 0), in: .rect(cornerRadius: 13))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .keyboardShortcut(KeyEquivalent(Character(String(i + 1))))
                .help("Use \(preset.name)")
            }
        }
    }

    func reverse() {
        (palette.start, palette.end) = (palette.end, palette.start)
    }

    private func copyCode() {
        let board = NSPasteboard.general
        board.clearContents()
        copied = board.setString(palette.source(direction), forType: .string)
        copyNumber += 1
        let current = copyNumber
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            if copyNumber == current { copied = false }
        }
    }
}

private struct Dial: View {
    @Binding var direction: Direction

    var body: some View {
        ZStack {
            Circle().fill(.black.opacity(0.14))
            Circle().strokeBorder(.white.opacity(0.68), lineWidth: 1.5)
            Circle().frame(width: 12, height: 12)
                .offset(x: 39).rotationEffect(.degrees(Double(direction.degrees)))
            Text("\(direction.degrees)°").monospacedDigit().font(.system(size: 16, weight: .semibold))
        }
        .frame(width: 80, height: 80)
        .contentShape(.circle)
        .gesture(DragGesture(minimumDistance: 0).onChanged { event in
            let x = event.location.x - 40, y = event.location.y - 40
            if hypot(x, y) > 4 { direction.degrees = (Int((atan2(y, x) * 180 / .pi).rounded()) + 360) % 360 }
        })
        .help("Drag to change the gradient angle")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Gradient angle")
        .accessibilityValue("\(direction.degrees) degrees")
        .accessibilityAdjustableAction { direction.turn($0 == .increment ? 1 : -1) }
        .focusable()
        .onMoveCommand { move in
            switch move {
            case .left, .up: direction.turn(-1)
            case .right, .down: direction.turn(1)
            default: break
            }
        }
    }
}
