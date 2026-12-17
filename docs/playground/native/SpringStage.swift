import ForeignViewsModules
import SwiftUI

struct SpringStage: View {
    let options: SpringStageOptions
    let events: SpringStageEvents
    let children: NativeChildren
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var motion = Motion()
    @State private var grip: CGFloat?

    private struct Motion {
        static let spring = Spring(stiffness: 260, damping: 11)
        static let rest: CGFloat = 477.5
        var x: CGFloat = rest
        var velocity: CGFloat = 0
        var start: Date?

        func position(at date: Date) -> CGFloat {
            guard let start else { return x }
            return Self.spring.value(fromValue: x, toValue: Self.rest,
                initialVelocity: velocity, time: max(0, date.timeIntervalSince(start)))
        }
    }

    var body: some View {
        GeometryReader { frame in
            let scale = min(frame.size.width / 678, frame.size.height / 228)
            TimelineView(.animation(paused: motion.start == nil)) { tick in
                stage(x: motion.position(at: tick.date))
            }
            .frame(width: 678, height: 228)
            .coordinateSpace(name: "stage")
            .scaleEffect(scale)
            .position(x: frame.size.width / 2, y: frame.size.height / 2)
        }
        .background(DotGrid())
        .overlay(alignment: .bottom) {
            children.padding(.leading, 17).padding(.trailing, 12).padding(.bottom, 11)
        }
        .onChange(of: options.replay) { release(Motion.rest + 105) }
        .onChange(of: reduceMotion) { reset() }
        .task(id: motion.start) {
            // Stop sampling once the spring has settled. A new grab cancels this task.
            guard motion.start != nil else { return }
            try? await Task.sleep(for: .seconds(1.8))
            if !Task.isCancelled { reset() }
        }
    }

    private func stage(x: CGFloat) -> some View {
        SpringArt(x: x)
            .overlay(alignment: .topLeading) {
                Circle().fill(.clear).frame(width: 70, height: 70)
                    .contentShape(Circle())
                    .focusable()
                    .onKeyPress(.leftArrow) { release(Motion.rest - 72); return .handled }
                    .onKeyPress(.rightArrow) { release(Motion.rest + 72); return .handled }
                    .onKeyPress(.return) { release(Motion.rest + 105); return .handled }
                    .onKeyPress(keys: [.home, .escape]) { _ in reset(); return .handled }
                    .onTapGesture(count: 2) { reset() }
                    .simultaneousGesture(DragGesture(minimumDistance: 1, coordinateSpace: .named("stage"))
                        .onChanged { drag in
                            if grip == nil { grip = drag.startLocation.x - x }
                            motion = Motion(x: min(620, max(320, drag.location.x - (grip ?? 0))))
                        }
                        .onEnded { drag in release(motion.x, velocity: drag.velocity.width) })
                    .accessibilityElement()
                    .accessibilityAddTraits(.isButton)
                    .accessibilityLabel("Spring puck")
                    .accessibilityHint("Drag and release, or use the left and right arrow keys.")
                    .accessibilityAction { release(Motion.rest + 105) }
                    .accessibilityAdjustableAction { release(Motion.rest + ($0 == .increment ? 72 : -72)) }
                    .position(x: x, y: 104)
            }
    }

    private func reset() {
        grip = nil
        motion = Motion()
    }

    private func release(_ x: CGFloat, velocity: CGFloat = 0) {
        grip = nil
        motion = reduceMotion ? Motion() : Motion(x: x, velocity: min(1650, max(-1650, velocity)), start: .now)
    }
}
