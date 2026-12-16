import AppKit
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor @Test func hybridBoundariesRetainTheNativeViewAndReleaseDelegates() throws {
    _ = NSApplication.shared
    let registry = NativeRegistry()
    try BuiltinModules.install(in: registry)
    let sink: ElementSink = { _,_,_,_,_,_ in }
    func native(_ id: UInt32, _ name: String, _ config: String) throws -> Element {
        let e = Element(id: id, kind: .native,
                        props: Props(nativeType: name, nativeConfig: config), sink: sink)
        e.recipe = try registry.prepare(e.props, previous: nil)
        return e
    }
    let stack = try native(1,"appkit.stack@1", #"{"vertical":true}"#)
    let field = try native(3,"appkit.search@2", #"{"placeholder":"Find"}"#)
    let swift = Element(id: 2, kind: .vstack, props: Props(height: 60, fill: true, opacity: 0.8),
                        children: [field], sink: sink)
    let msl = """
      fragment float4 fvFragment(FVVertex v [[stage_in]]) { return float4(v.uv,0.,1.); }
      """
    let metal = Element(id: 4, kind: .metal, props: Props(grow: true, shader: msl, paused: true), sink: sink)
    stack.children = [swift, metal]
    let root = WindowContent(frame: NSRect(x:0,y:0,width:450,height:270))
    root.install(stack.project().view)
    root.layoutSubtreeIfNeeded()
    let hosting = try #require(swift.projection?.view as? NSHostingView<NativeView>)
    _ = hosting.fittingSize
    hosting.layoutSubtreeIfNeeded()
    let control = try #require(field.projection?.view as? NSSearchField)
    #expect(control.isDescendant(of: hosting))
    #expect(control.placeholderString == "Find")
    #expect(hosting.alphaValue == 1)
    #expect(field.projection?.appKitParent == false)
    let canvas = try #require(metal.projection?.view as? ForeignViewsNative.Canvas)
    #expect(canvas.isDescendant(of: root))
    #expect(canvas.delegate != nil && canvas.isPaused)
    field.props.nativeConfig = #"{"placeholder":"Search again"}"#
    field.recipe = try registry.prepare(field.props, previous: field.recipe)
    field.projection?.update(field)
    metal.props.paused = false
    metal.projection?.update(metal)
    #expect(control === field.projection?.view)
    #expect(control.placeholderString == "Search again")
    #expect(canvas === metal.projection?.view)
    #expect(!canvas.isPaused)
    root.install(nil)
    for element in [stack, swift, field, metal] { element.dispose() }
    #expect(control.delegate == nil && control.target == nil)
    #expect(canvas.input == nil && canvas.delegate == nil && canvas.isPaused)
}
