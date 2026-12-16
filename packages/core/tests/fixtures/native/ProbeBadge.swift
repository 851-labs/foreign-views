import ForeignViewsModules
import SwiftUI

struct ProbeBadge: View {
    let options: ProbeBadgeOptions
    let events: ProbeBadgeEvents
    let children: NativeChildren

    var body: some View {
        GroupBox(options.prefix ?? "Probe") {
            children
        }
        .padding()
        .onAppear { events.onReady(options.seed) }
    }
}
