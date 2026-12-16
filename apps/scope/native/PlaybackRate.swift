import SwiftUI

/// This is an ordinary SwiftUI view. The popover, focus, and presentation
/// state live here. TypeScript receives the chosen clock multiplier.
struct PlaybackRate: View {
    let options: PlaybackRateOptions
    let events: PlaybackRateEvents
    let bindings: PlaybackRateBindings
    let slots: PlaybackRateSlots
    @State private var showing = false

    var body: some View {
        Button { showing.toggle() } label: {
            HStack(spacing: 5) {
                Image(systemName: "speedometer")
                slots.label
            }
        }
        .buttonStyle(.glass)
        .controlSize(.large)
        .help("Playback speed")
        .popover(isPresented: $showing) {
            VStack(alignment: .leading, spacing: 12) {
                slots.heading
                HStack {
                    Slider(value: bindings.speed, in: 0.25...2, step: 0.05)
                        .accessibilityLabel("Multiplier")
                    Text(bindings.speed.wrappedValue.formatted(.number.precision(.fractionLength(2))) + "×")
                        .monospacedDigit()
                }
                HStack(spacing: 6) {
                    ForEach([0.25, 0.5, 1, 1.5, 2] as [Double], id: \.self) { rate in
                        Button {
                            bindings.speed.wrappedValue = rate
                            showing = false
                        } label: {
                            Text(rate.formatted() + "×").monospacedDigit()
                        }
                        .buttonStyle(.bordered)
                        .tint(rate == bindings.speed.wrappedValue ? .accentColor : .secondary)
                    }
                }
            }.padding(16)
        }
    }
}
