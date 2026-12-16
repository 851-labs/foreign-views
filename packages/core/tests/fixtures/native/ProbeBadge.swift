import SwiftUI

struct ProbeBadge: View {
    let options: ProbeBadgeOptions
    let events: ProbeBadgeEvents
    let slots: ProbeBadgeSlots

    var body: some View {
        GroupBox {
            slots.detail.onAppear { events.onReady(options.seed) }
        } label: {
            HStack {
                if let prefix = options.prefix { Text(prefix) }
                slots.heading
            }
        }
        .padding()
    }
}
