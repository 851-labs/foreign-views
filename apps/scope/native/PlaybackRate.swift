import ForeignViewsModules
import SwiftUI

/// This is an ordinary SwiftUI view. The popover, focus, and presentation
/// state live here. TypeScript receives the chosen clock multiplier.
struct PlaybackRate: View {
    let options: PlaybackRateOptions
    let events: PlaybackRateEvents
    let children: NativeChildren
    @State private var showing = false

    var body: some View {
        Button { showing.toggle() } label: {
            HStack(spacing: 5) {
                Image(systemName: "speedometer")
                children
            }
        }
        .buttonStyle(.glass)
        .controlSize(.large)
        .help("Playback speed")
        .popover(isPresented: $showing) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Playback speed").font(.headline)
                HStack(spacing: 6) {
                    ForEach([0.25, 0.5, 1, 1.5, 2] as [Double], id: \.self) { rate in
                        Button {
                            events.onRate(rate)
                            showing = false
                        } label: {
                            Text(rate.formatted() + "×").monospacedDigit()
                        }
                        .buttonStyle(.bordered)
                        .tint(rate == options.speed ? .accentColor : .secondary)
                    }
                }
            }.padding(16)
        }
    }
}
