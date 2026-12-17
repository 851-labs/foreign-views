import Foundation
import Testing
@testable import ForeignViewsNative

@Test func normalizedCanvasCoordinates() {
    let bounds = CGRect(x: 10, y: 20, width: 200, height: 80)
    let p = CGPoint(x: 60, y: 30)
    #expect(MetalInteraction.normalized(p, in: bounds, flipped: true) == SIMD2<Float>(0.25, 0.125))
    #expect(MetalInteraction.normalized(p, in: bounds, flipped: false) == SIMD2<Float>(0.25, 0.875))
    let outside = CGPoint(x: -1, y: 200)
    #expect(MetalInteraction.normalized(outside, in: bounds, flipped: true) == SIMD2<Float>(0, 1))
    #expect(MetalInteraction.normalized(p, in: .zero, flipped: true) == nil)
}

@Test func pausedPointerStaysLocalAcrossEditsAndResets() {
    var state = MetalInteraction()
    var props = Props(uniforms: [1, 2, 3], paused: true)
    var frame = [Float](repeating: 0, count: 24)
    frame[2] = 45
    frame[6] = 900
    state.update(from: nil, to: props)
    setParameters(&frame, values: props.uniforms!)
    state.write(to: &frame)
    #expect(Array(frame[4...5]) == [0.5, 0.5])
    #expect(state.track(.down, at: .zero) == nil)
    for i in 1...120 {
        let p = SIMD2<Float>(Float(i)/120, 0.75)
        #expect(state.track(.move, at: p) == nil)
        state.write(to: &frame)
        #expect(frame[4] == p.x && frame[5] == p.y)
    }
    #expect(state.track(.up, at: SIMD2(0.9, 0.6)) == nil)
    var changed = props
    changed.uniforms = [9, 8, 7]
    state.update(from: props, to: changed)
    setParameters(&frame, values: changed.uniforms!)
    state.write(to: &frame)
    #expect(Array(frame[4...5]) == [0.9, 0.6])
    #expect(Array(frame[8...10]) == [9, 8, 7])
    props = changed
    changed.interactionReset = 1
    state.update(from: props, to: changed)
    state.write(to: &frame)
    #expect(Array(frame[4...5]) == [0.5, 0.5])
    #expect(frame[2] == 45 && frame[6] == 900)
    _ = state.track(.down, at: .zero)
    props = changed
    changed.reset = 1
    state.update(from: props, to: changed)
    _ = state.track(.up, at: .zero)
    state.write(to: &frame)
    #expect(Array(frame[4...5]) == [0.5, 0.5])
}

@Test func dragCallbacksAreIndependent() {
    for moves in [false, true] {
        for end in [false, true] {
            var state = MetalInteraction()
            var props = Props()
            props.wantsDrag = moves
            props.wantsDragEnd = end
            state.update(from: nil, to: props)
            for _ in 0..<2 {
                #expect(state.track(.down, at: .zero) == (moves ? .dragStart : nil))
                #expect(state.track(.move, at: SIMD2(0.2, 0.7)) == (moves ? .drag : nil))
                #expect(state.track(.up, at: SIMD2(0.3, 0.7)) == (end ? .dragEnd : nil))
                #expect(state.track(.up, at: .zero) == nil)
            }
        }
    }
}

@Test func nativeOrbitSurvivesZoomAndSelectionUntilRecentered() {
    var state = MetalInteraction()
    var initial = Props(uniforms: [1, 2, 3, 4, 5, 0.25, 0.36, 1, 1, 1000])
    initial.orbitOffset = 5
    var frame = [Float](repeating: 0, count: 24)
    state.update(from: nil, to: initial)
    setParameters(&frame, values: initial.uniforms!)
    #expect(state.track(.down, at: SIMD2(0.5, 0)) == nil)
    state.write(to: &frame)
    #expect(frame[13] == 0.25 && frame[14] == 0.36)
    #expect(state.track(.move, at: SIMD2(0.75, 1)) == nil)
    #expect(state.track(.up, at: SIMD2(0.75, 1)) == nil)
    state.write(to: &frame)
    let yaw = frame[13]
    #expect(abs(yaw - (0.25 - Float.pi/2)) < 0.00001)
    #expect(frame[14] == .pi/2)

    var edited = initial
    edited.uniforms = [2, 3, 4, 5, 6, 0.25, 0.36, 0, 1.2, 10000]
    state.update(from: initial, to: edited)
    setParameters(&frame, values: edited.uniforms!)
    state.write(to: &frame)
    #expect(Array(frame[12...17]) == [6, yaw, .pi/2, 0, 1.2, 10000])
    var centered = edited
    centered.interactionReset = 1
    state.update(from: edited, to: centered)
    state.write(to: &frame)
    #expect(frame[13] == 0.25 && frame[14] == 0.36)

    _ = state.track(.down, at: SIMD2(1, 1))
    _ = state.track(.up, at: .zero)
    state.write(to: &frame)
    #expect(abs(frame[13] - 0.25) < 0.00001)
    #expect(frame[14] == -.pi/2)
    var target = centered
    target.uniforms?[5] = -1
    state.update(from: centered, to: target)
    state.write(to: &frame)
    #expect(frame[13] == -1 && frame[14] == 0.36)
}
