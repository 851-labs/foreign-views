import AppKit
import SwiftUI
import ForeignViewsModules
import Testing
@testable import ForeignViewsNative

private enum Chrome: NativeSwiftComponent {
    struct Options: Decodable { let title: String }
    static let acceptsChildren = true
    static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> some View {
        GroupBox(options.title) { children }
    }
}

@MainActor @Test func swiftUIFactoryChecksItsContractBeforeRendering() throws {
    let registry = NativeRegistry()
    try registry.registerSwiftUI("test.chrome@2", Chrome.self, contract: "v2")
    #expect(throws: WireError.self) { try registry.registerSwiftUI("test.chrome@2", Chrome.self) }
    #expect(throws: WireError.self) { try registry.register("test.chrome@2", StackControl.self) }
    #expect(throws: WireError.self) { try registry.register("test.stack@1", StackControl.self, acceptsChildren: false) }
    #expect(registry.capabilities.count == 1)
    #expect(registry.capabilities.first?.kind == "swiftui")
    #expect(registry.capabilities.first?.children == true)
    let p = Props(nativeType: "test.chrome@2", nativeConfig: #"{"$contract":"v2","title":"Meter"}"#)
    var wrong = p
    wrong.nativeConfig = #"{"$contract":"v1","title":"Meter"}"#
    #expect(throws: WireError.self) { try registry.prepare(wrong, previous: nil) }
    wrong.nativeConfig = #"{"title":"Meter"}"#
    #expect(throws: WireError.self) { try registry.prepare(wrong, previous: nil) }
    wrong = p
    wrong.nativeData = Data([0])
    #expect(throws: NativeModuleError.self) { try registry.prepare(wrong, previous: nil) }
    let element = Element(id: 1, kind: .native, props: p) { _,_,_,_,_,_ in }
    let child = Element(id: 2, kind: .text, props: Props(text: "Shared environment")) { _,_,_,_,_,_ in }
    element.children = [child]
    element.recipe = try registry.prepare(p, previous: nil)
    let host = try #require(element.project().view as? NSHostingView<NativeView>)
    #expect(host.fittingSize.width > 0)
    #expect(child.projection == nil)
    let context = NativeContext(element)
    #expect(context.isMounted)
    element.dispose()
    child.dispose()
    #expect(!context.isMounted)
}
