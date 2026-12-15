import SwiftUI

public typealias Counter = @convention(c) (Int32) -> Int32

@MainActor @Observable
final class Demo {
    let updateCounter: Counter
    var tick: Int32 = 0
    var count: Int32 = 0
    var sunset = false
    var level = 0.33
    var name = ""
    var greeting = ""

    init(_ callback: @escaping Counter) {
        updateCounter = callback
    }

    func change(_ delta: Int32) {
        count = updateCounter(delta)
    }

    func greet() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        greeting = trimmed.isEmpty ? "Hello from Bun!" : "Hello, \(trimmed)!"
    }
}

struct GlassView: View {
    let demo: Demo
    @State private var sparkle = 0
    @FocusState private var editing: Bool

    var body: some View {
        @Bindable var demo = demo
        ZStack {
            Backdrop(sunset: demo.sunset)
                .ignoresSafeArea()
                .onTapGesture { editing = false }
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Liquid Glass from Bun").font(.system(size: 22, weight: .bold))
                    Text("bun:ffi → SwiftUI .glassEffect()").foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 82)
                .glassEffect(.regular, in: .rect(cornerRadius: 28))

                HStack(spacing: 9) {
                    Image(systemName: "person.fill").foregroundStyle(.secondary)
                    TextField("Your name", text: $demo.name)
                        .textFieldStyle(.plain)
                        .focused($editing)
                        .onSubmit { greet() }
                        .onChange(of: demo.name) { demo.greeting = "" }
                }
                .padding(.horizontal, 16)
                .frame(height: 40)
                .glassEffect(in: .capsule)

                HStack(spacing: 10) {
                    Button { demo.change(-1) } label: {
                        Image(systemName: "minus").frame(width: 26, height: 12)
                    }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.capsule)
                    .accessibilityLabel("Decrease")
                    Text("\(demo.count)")
                        .font(.system(size: 44, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.38)
                        .frame(width: 110, height: 68)
                        .glassEffect(in: .rect(cornerRadius: 22))
                        .contentTransition(.numericText(value: Double(demo.count)))
                        .animation(.snappy(duration: 0.22), value: demo.count)
                    Button { demo.change(1) } label: {
                        Image(systemName: "plus").frame(width: 22, height: 20)
                    }
                    .controlSize(.large)
                    .buttonStyle(.glassProminent)
                    .buttonBorderShape(.capsule)
                    .tint(.blue)
                    .accessibilityLabel("Increase")
                }

                HStack(spacing: 10) {
                    Button(action: greet) {
                        Image(systemName: "sparkles")
                            .symbolEffect(.bounce, value: sparkle)
                            .frame(width: 19, height: 16)
                    }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.capsule)
                    .accessibilityLabel("Say hello")
                    .help("Say hello")
                    if !demo.greeting.isEmpty {
                        Text(demo.greeting)
                            .lineLimit(1)
                            .padding(.horizontal, 12)
                            .frame(height: 28)
                            .glassEffect(in: .capsule)
                            .transition(.scale(scale: 0.6, anchor: .leading).combined(with: .opacity))
                    }
                }
                .frame(height: 28)

                VStack(alignment: .leading, spacing: 10) {
                    Toggle("Sunset backdrop", isOn: $demo.sunset)
                        .toggleStyle(.switch)
                        .tint(.blue)
                        .fixedSize()
                    HStack(spacing: 10) {
                        Image(systemName: "speaker.wave.2.fill").frame(width: 18)
                        Slider(value: $demo.level, in: 0...1) { Text("Demo volume") }
                            .labelsHidden()
                            .tint(.blue)
                        Text(demo.level, format: .percent.precision(.fractionLength(0)))
                            .monospacedDigit()
                            .frame(width: 44)
                    }
                }
                .padding(.horizontal, 16)
                .frame(height: 84)
                .glassEffect(in: .rect(cornerRadius: 24))

                Spacer(minLength: 0)
                Text("Bun event loop alive · tick \(demo.tick)")
                    .font(.system(size: 10, weight: .medium))
                    .monospacedDigit()
                    .padding(.horizontal, 12)
                    .frame(height: 25)
                    .glassEffect(in: .capsule)
            }
            .padding(.horizontal, 22)
            .padding(.top, 64)
            .padding(.bottom, 32)
            .ignoresSafeArea()
        }
        .frame(minWidth: 460, minHeight: 520)
        .environment(\.colorScheme, .light)

    }

    private func greet() {
        editing = false
        sparkle += 1
        withAnimation(.spring(duration: 0.35)) { demo.greet() }
    }
}

private struct Backdrop: View {
    let sunset: Bool
    @State private var start = Date()

    // The middle mesh point drifts while the perimeter stays pinned to the window.
    private static let cool = palette([0x6042ff,0x008aff,0x00c2b7,
                                      0xcf23da,0xff2e55,0x00bddd,
                                      0x007aff,0x00c69a,0xff8420])
    private static let warm = palette([0xff831d,0xff2e55,0xba28dc,
                                      0xff2e45,0xffdb00,0x5856f5,
                                      0xbf29dc,0xff891f,0xff2d55])

    private static func palette(_ values: [Int]) -> [Color] {
        values.map { value in
            Color(red: Double(value >> 16)/255, green: Double((value >> 8) & 255)/255,
                  blue: Double(value & 255)/255)
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1/60)) { context in
            let t = Float(context.date.timeIntervalSince(start))
            let points: [SIMD2<Float>] = [
                [0,0], [0.5,0], [1,0],
                [0,0.5], [0.5 - 0.16 * cos(t * 0.46), 0.5 + 0.15 * sin(t * 0.55)], [1,0.5],
                [0,1], [0.5,1], [1,1]
            ]
            ZStack {
                MeshGradient(width: 3, height: 3, points: points, colors: Self.cool)
                MeshGradient(width: 3, height: 3, points: points, colors: Self.warm)
                    .opacity(sunset ? 1 : 0)
                    .animation(.easeInOut(duration: 0.55), value: sunset)
            }
        }
    }
}
