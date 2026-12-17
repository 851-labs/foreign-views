import AppKit
import ForeignViewsModules
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor private final class EditorModule: NativeControllerComponent, NativeCommandComponent {
    final class Editor: NSViewController {
        let field = NSSearchField()
        var hadParentAtLoad = false
        override func loadView() {
            hadParentAtLoad = parent != nil
            view = field
        }
    }

    struct Options: Decodable { let hint: String }
    enum Command: String, Decodable { case focus }
    let editor = Editor()
    var controller: NSViewController { editor }
    let context: NativeContext
    var stops = 0
    init(context: NativeContext) { self.context = context }
    func update(_ state: Options) { editor.field.placeholderString = state.hint }
    func perform(_ command: Command) { editor.view.window?.makeFirstResponder(editor.field) }
    func dismantle() {
        #expect(controller.parent == nil)
        #expect(!context.isMounted)
        stops += 1
    }
}

@Test @MainActor func controllersKeepARealParentAndFocusUntilUnmount() throws {
    _ = NSApplication.shared
    let registry = try NativeRegistry.installed()
    let name = "test.editor@1"
    #expect(throws: WireError.self) { try registry.register(name, EditorModule.self) }
    try registry.registerController(name, EditorModule.self)
    #expect(registry.capabilities.first { $0.name == name }?.kind == "controller")
    let hint = field(.nativeConfig, #"{"hint":"Recipient"}"#)
    let editor = create(1, .native, [field(.nativeType, name), hint])
    let sibling = create(2, .native, [field(.nativeType, "appkit.label@1"), field(.nativeConfig, #"{"text":"To"}"#)])
    let stack = create(3, .native, [field(.nativeType, "appkit.stack@1"), field(.nativeConfig, "{}")], [2])
    let command = Array(#""focus""#.utf8)
    let focus = [UInt8(4)] + le(1) + le(UInt32(command.count)) + command

    for host in ["appkit", "swiftui", "stack in swiftui", "swiftui in appkit"] {
        var events = 0
        let tree = Tree(registry: registry) { _,_,_,_,_,_ in events += 1 }
        let rect = NSRect(x: 0, y: 0, width: 360, height: 120)
        let window = NSWindow(contentRect: rect, styleMask: [.titled], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        let content = WindowContent(frame: rect)
        defer { tree.dispose(); window.close() }

        if host.hasSuffix("appkit") {
            tree.content = content
            window.contentViewController = content.makeController()
        } else {
            window.contentView = NSHostingView(rootView: NativeView(element: tree.root))
        }
        func layout() {
            window.contentView?.layoutSubtreeIfNeeded()
            _ = window.contentView?.fittingSize
            window.contentView?.layoutSubtreeIfNeeded()
        }
        let inStack = host == "appkit" || host == "stack in swiftui"
        if inStack {
            // Insert a controller after the containing AppKit stack has mounted.
            try apply(packet(sibling, stack, splice(0,0,0,[3])), to: tree)
            layout()
            try apply(packet(editor, splice(3,1,0,[1])), to: tree)
        } else if host == "swiftui" {
            try apply(packet(editor, splice(0,0,0,[1])), to: tree)
        } else {
            try apply(packet(editor, create(4,.vstack,[],[1]), splice(0,0,0,[4])), to: tree)
        }
        layout()
        let module = try #require(tree.elements[1]?.projection?.control as? EditorModule, "\(host)")
        let parent = try #require(module.editor.parent)
        #expect(parent.children.count == 1 && module.editor.hadParentAtLoad)
        #expect(module.view.window === window)
        #expect(module.view.nextResponder === module.editor)
        if host == "appkit" { #expect(parent === window.contentViewController) }

        try apply(packet(focus), to: tree)
        let responder = try #require(window.firstResponder)
        #expect(responder === module.editor.field.currentEditor())
        let change = patch(1, [field(.nativeConfig, #"{"hint":"Address"}"#)])
        #expect(throws: WireError.self) { try apply(packet(change, splice(1,0,0,[2])), to: tree) }
        #expect(module.editor.field.placeholderString == "Recipient")
        try apply(packet(change), to: tree)
        layout()
        #expect(module.editor.field.placeholderString == "Address")
        #expect(responder === window.firstResponder && module.editor.parent === parent)
        #expect(module.stops == 0)

        let other = tree.elements[2]?.projection?.view
        try apply(packet(inStack ? splice(3,1,1,[]) : splice(0,0,1,[])), to: tree)
        layout()
        #expect(parent.children.isEmpty && module.editor.parent == nil)
        #expect(module.view.superview == nil && module.view.window == nil)
        if inStack { #expect(other === tree.elements[2]?.projection?.view && other?.window === window) }
        module.context.emit("stale")
        #expect(events == 0)
        tree.dispose()
        #expect(module.stops == 1)
    }
}
