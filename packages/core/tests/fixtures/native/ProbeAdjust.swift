import SwiftUI

struct ProbeAdjust: View {
    let options: ProbeAdjustOptions
    let events: ProbeAdjustEvents
    let bindings: ProbeAdjustBindings
    @State private var started = false

    // SwiftUI can suppress a third call to the same onChange in one
    // display frame. Observe the single transition the test needs. The
    // worker still checks the order of every edit, including the first one.
    private var acknowledged: Bool {
        options.editSequences?["level"] == 2 && options.editSequences?["enabled"] == 1
    }

    var body: some View {
        VStack {
            Stepper("Level \(bindings.level.wrappedValue)", value: bindings.level, in: 0...8)
            Toggle("Enabled", isOn: bindings.enabled)
        }
        .padding()
        .onAppear {
            guard !started else { return }
            started = true
            // A single main actor turn. There cannot be a round trip to the
            // worker between writes. The controls read the same two Bindings.
            bindings.level.wrappedValue = 2
            guard bindings.level.wrappedValue == 2 else { return }
            bindings.enabled.wrappedValue = true
            bindings.level.wrappedValue = 4
            guard bindings.enabled.wrappedValue, bindings.level.wrappedValue == 4 else { return }
            events.onImmediate()
        }
        .onChange(of: acknowledged) { _, ready in
            if ready, bindings.level.wrappedValue == 3, bindings.enabled.wrappedValue {
                events.onCorrected()
            }
        }
    }
}
