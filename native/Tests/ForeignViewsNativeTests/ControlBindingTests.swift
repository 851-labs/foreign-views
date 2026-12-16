import AppKit
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

@MainActor private final class LevelControl: NSObject, NativeComponent {
    struct Options: Decodable {
        let gain: Double
        let revision: Int
        let tag: Int
    }
    static func bindings(_ options: Options) -> [NativeBindingUpdate] {
        [NativeBindingUpdate("gain", options.gain, event: "onChange", revision: options.revision)]
    }
    let slider = NSSlider(frame: .zero)
    let context: NativeContext
    var view: NSView { slider }

    init(context: NativeContext) {
        self.context = context
        super.init()
        slider.minValue = 0
        slider.maxValue = 1
        slider.target = self
        slider.action = #selector(changed)
    }
    @objc func changed() { context.setBoundValue("gain", slider.doubleValue) }
    func update(_ options: Options) {
        slider.tag = options.tag
        slider.doubleValue = context.boundValue("gain", fallback: options.gain)
    }
    func dismantle() { slider.target = nil; slider.action = nil }
}

@MainActor private var emitted: [Double] = []

@MainActor @Test func appKitBindingProtectsImmediateEditsAcrossDelayedAndRejectedCommits() throws {
    _ = NSApplication.shared
    let registry = NativeRegistry()
    try registry.register("test.level@1", LevelControl.self)
    emitted = []
    let tree = Tree(registry:registry) { _,_,_,revision,_,_ in
        MainActor.assumeIsolated { emitted.append(revision) }
    }
    defer { tree.dispose() }
    func options(_ gain: Double, _ revision: Int) -> [UInt8] {
        field(.nativeConfig, #"{"gain":\#(gain),"revision":\#(revision),"tag":\#(revision + 1)}"#)
    }
    try apply(packet(create(1,.native,[field(.nativeType,"test.level@1"),options(0.1,0)]),
                     splice(0,0,0,[1])),to:tree)
    let element = try #require(tree.elements[1])
    let control = try #require(element.project().control as? LevelControl)
    let slider = control.slider
    #expect(slider.doubleValue == 0.1)
    for value in [0.6,0.6,0.8] {
        slider.doubleValue = value
        #expect(slider.sendAction(slider.action, to: slider.target))
    }
    #expect(emitted == [1,2])
    try apply(packet(patch(1,[options(0.6,1)])),to:tree)
    #expect(slider.doubleValue == 0.8 && slider.tag == 2)
    #expect(throws:(any Error).self) { try apply(packet(patch(1,[options(0.4,2)]),patch(99,[])),to:tree) }
    #expect(throws:(any Error).self) { try apply(packet(patch(1,[options(0.3,3)])),to:tree) }
    #expect(slider.doubleValue == 0.8 && slider.tag == 2)
    #expect(control.context.boundValue("gain", fallback:Double.zero) == 0.8)
    try apply(packet(patch(1,[options(0.75,2)])),to:tree)
    #expect(element.project().view === slider)
    #expect(slider.doubleValue == 0.75 && slider.tag == 3)
    try apply(packet(splice(0,0,1,[])),to:tree)
    #expect(slider.target == nil && slider.action == nil)
    control.context.setBoundValue("gain",0.4)
    #expect(emitted == [1,2])
}
