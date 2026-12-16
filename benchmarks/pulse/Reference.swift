import AppKit
import SwiftUI

let size = NSSize(width: 826, height: 446)
let minimum = NSSize(width: 710, height: 432)
let appearance = NSAppearance.Name.darkAqua
@MainActor let background = NSColor(rgb(0x131417))

@MainActor func content(_ bounds: NSRect) -> NSView {
    let view = Pulse()
        #if !PULSE_STANDALONE || PULSE_CONTROLS
        .environment(\.accessibilityEnabled, true)
        #endif
        .frame(maxWidth: .infinity, maxHeight: .infinity).ignoresSafeArea()
    let host = NSHostingView(rootView: view)
    host.safeAreaRegions = []
    return host
}

private func rgb(_ value: Int) -> Color {
    Color(red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255,
          blue: Double(value & 255) / 255)
}

private let ink = rgb(0xf4f5f7), muted = rgb(0xa5a9b2), pad = rgb(0x2c2e34)
private let accent = rgb(0xadf5cf), canvas = rgb(0x131417)
private let names = ["Coral", "Gold", "Mint", "Iris"]
private let colors = [0xff836f, 0xfec96d, 0x63debb, 0xaf9bfd].map(rgb)
private let initial = ["x...x...x...x...", "..x...xx..x...x.", "x.x.x.x.x.x.x.x.", ".x..xx...x.xx..x"]
    .map { line in line.map { $0 == "x" } }

#if PULSE_STANDALONE
// The optimizer removes the instrumentation at each call site.
@inline(__always) private func mark() {}
#else
// The reference reports native state writes. It doesn't create bridge packets.
@MainActor private let mark: @convention(c) () -> Void = {
    let url = Bundle.main.privateFrameworksURL!.appending(path: "libWindowProbe.dylib")
    let lib = dlopen(url.path, RTLD_NOW)!
    return unsafeBitCast(dlsym(lib, "fv_state")!, to: (@convention(c) () -> Void).self)
}()
#endif

private struct Pulse: View {
    @State private var score = initial
    @State private var hidden = [false, false, false, false]
    @State private var tempo = 108.0
    @State private var step = 0
    @State private var playing = false
    @State private var timer: Timer?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private func tick() {
        timer?.invalidate()
        timer = nil
        guard playing else { return }
        timer = Timer.scheduledTimer(withTimeInterval: 15 / tempo, repeats: true) { _ in
            MainActor.assumeIsolated {
                step = (step + 1) % 16
                mark()
            }
        }
    }

    private func reset() {
        playing = false
        step = 0
        tempo = 108
        score = initial
        hidden = [false, false, false, false]
        mark()
    }

    private var count: Int {
        score.indices.reduce(0) { n, i in n + (hidden[i] ? 0 : score[i].filter { $0 }.count) }
    }

    var body: some View {
        VStack(spacing: 22) {
            header
            VStack(spacing: 8) {
                cursor
                ForEach(0..<4) { i in track(i) }
            }
            footer
        }
        .padding(.horizontal, 27).padding(.top, 40).padding(.bottom, 24)
        .frame(maxWidth: 1040)
        .foregroundStyle(ink)
        .onChange(of: playing) { tick() }
        .onChange(of: tempo) { tick() }
        .onDisappear { timer?.invalidate() }
        #if !PULSE_STANDALONE
        .onAppear { mark() }
        #endif
    }

    private var header: some View {
        HStack(spacing: 15) {
            HStack(spacing: 4) {
                ForEach(0..<4) { i in
                    let height: CGFloat = hidden[i] ? 5 : score[i][step] ? 36 : 15
                    RoundedRectangle(cornerRadius: 4).fill(colors[i])
                        .frame(width: 7, height: height)
                        .animation(reduceMotion ? nil : .snappy(duration: 0.13), value: height)
                }
            }.frame(width: 43)
            VStack(alignment: .leading, spacing: 1) {
                Text("Pulse").font(.system(size: 25, weight: .bold, design: .rounded))
                Text("Light sequencer").font(.system(size: 12)).foregroundStyle(muted)
            }
            Spacer(minLength: 0)
            Slider(value: Binding(get: { tempo }, set: { next in
                if next.rounded() != tempo { tempo = next.rounded(); mark() }
            }), in: 60...180) { Text("Tempo") }
                .labelsHidden().tint(accent).frame(width: 135)
            HStack(spacing: 5) {
                Text(String(Int(tempo))).font(.system(size: 18, weight: .semibold).monospacedDigit()).frame(width: 36)
                Text("BPM").font(.system(size: 11, weight: .medium)).foregroundStyle(muted)
            }.padding(.trailing, 9)
            Button {
                playing.toggle()
                mark()
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: playing ? "pause.fill" : "play.fill").font(.system(size: 14))
                    Text(playing ? "Pause" : "Play").font(.system(size: 14, weight: .bold))
                }.frame(width: 105, height: 40).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel(playing ? "Pause" : "Play")
            .keyboardShortcut(.space, modifiers: [])
            .background(accent, in: RoundedRectangle(cornerRadius: 20)).foregroundStyle(canvas)
        }.frame(height: 48)
    }

    private var cursor: some View {
        HStack(spacing: 14) {
            Text("TRACK").font(.system(size: 10, design: .monospaced)).tracking(1.3)
                .foregroundStyle(muted).frame(width: 94, alignment: .leading)
            ForEach(0..<4) { beat in
                HStack(spacing: 6) {
                    ForEach(0..<4) { k in
                        let j = beat * 4 + k
                        Button {
                            if step != j { step = j; mark() }
                        } label: {
                            HStack {
                                Text(String(format: "%02d", j + 1))
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(step == j ? canvas : muted)
                            }.frame(maxWidth: .infinity).frame(height: 24).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).accessibilityLabel("Jump to step \(j + 1)")
                        .accessibilityAddTraits(step == j ? .isSelected : [])
                        .frame(maxWidth: .infinity)
                        .background(step == j ? ink : canvas, in: RoundedRectangle(cornerRadius: 8))
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                    }
                }.frame(maxWidth: .infinity)
            }
        }
    }

    private func track(_ i: Int) -> some View {
        HStack(spacing: 14) {
            Button {
                hidden[i].toggle()
                mark()
            } label: {
                HStack(spacing: 9) {
                    Image(systemName: hidden[i] ? "eye.slash" : "eye").font(.system(size: 13))
                        .foregroundStyle(hidden[i] ? muted : colors[i]).frame(width: 19)
                    Text(names[i]).font(.system(size: 14, weight: .medium)).foregroundStyle(hidden[i] ? muted : ink)
                    Spacer(minLength: 0)
                }.frame(width: 94, height: 46).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel((hidden[i] ? "Unmute " : "Mute ") + names[i])
            ForEach(0..<4) { beat in
                HStack(spacing: 6) {
                    ForEach(0..<4) { k in key(i, beat * 4 + k) }
                }
                .frame(maxWidth: .infinity).opacity(hidden[i] ? 0.32 : 1)
                .animation(reduceMotion ? nil : .easeInOut(duration: 0.15), value: hidden[i])
            }
        }
    }

    private func key(_ i: Int, _ j: Int) -> some View {
        let on = score[i][j]
        let current = step == j
        let shape = RoundedRectangle(cornerRadius: 9, style: .continuous)
        return Button {
            score[i][j].toggle()
            mark()
        } label: {
            Image(systemName: "circle.fill").font(.system(size: 5))
                .foregroundStyle(canvas).opacity(on ? 0.6 : 0)
                .frame(maxWidth: .infinity).frame(height: 46).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(names[i]) step \(j+1)").accessibilityAddTraits(on ? .isSelected : [])
        .background(on ? colors[i] : pad, in: shape)
        .overlay { if current { shape.strokeBorder(ink, lineWidth: 1) } }
        .clipShape(shape).scaleEffect(playing && current ? 0.88 : 1)
        .animation(reduceMotion ? nil : .snappy(duration: 0.1), value: [on, current, playing && current])
    }

    private var footer: some View {
        HStack(spacing: 18) {
            Text(count == 1 ? "1 active pad" : "\(count) active pads")
                .font(.system(size: 13).monospacedDigit()).foregroundStyle(muted)
            Spacer(minLength: 0)
            Button {
                score = score.map { [$0[15]] + $0.dropLast() }
                mark()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "arrow.right.to.line")
                    Text("Shift")
                }.frame(height: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain).help("Move all pads one step right")
            Button {
                score = Array(repeating: Array(repeating: false, count: 16), count: 4)
                mark()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "eraser")
                    Text("Clear")
                }.frame(height: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain).help("Turn all pads off")
            Button(action: reset) {
                HStack(spacing: 6) {
                    Image(systemName: "arrow.counterclockwise")
                    Text("Reset").fontWeight(.medium)
                }.padding(.horizontal, 15).frame(height: 34).contentShape(Rectangle())
            }
            .buttonStyle(.plain).keyboardShortcut("r", modifiers: [.command, .shift])
            .background(pad, in: RoundedRectangle(cornerRadius: 17))
        }.font(.system(size: 13)).frame(height: 36)
    }
}
