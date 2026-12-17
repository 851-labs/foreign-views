import AppKit
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor struct WindowPresentationTests {
    private final class Delegate: NSObject, NSWindowDelegate {}

    private final class Application: WindowApplication {
        var mainMenu: NSMenu?
        var menuAtLaunch: NSMenu?
        var policy = NSApplication.ActivationPolicy.prohibited
        var allowsChange = true
        var activation: Bool?

        func finishLaunching() { menuAtLaunch = mainMenu }
        func setActivationPolicy(_ next: NSApplication.ActivationPolicy) -> Bool {
            if allowsChange { policy = next }
            return allowsChange
        }
        func activationPolicy() -> NSApplication.ActivationPolicy { policy }
        func activate(ignoringOtherApps flag: Bool) { activation = flag }
    }

    // Record front-window requests without sending any to the window server.
    private final class RecordingWindow: NSWindow {
        var requestedFront = false
        var resetResponder = false
        override func makeKeyAndOrderFront(_ sender: Any?) { requestedFront = true }
        override func makeFirstResponder(_ responder: NSResponder?) -> Bool {
            if requestedFront { resetResponder = responder == nil }
            return super.makeFirstResponder(responder)
        }
    }

    @Test func activationDependsOnLaunchModeAndHonorsOffscreenFailure() {
        // The isolated bridge test prepares NSApp. Keep this runner's policy intact.
        _ = NSApplication.shared
        let app = Application()
        app.allowsChange = false
        #expect(!WindowPresentation.prepare(app, offscreen: true))
        app.allowsChange = true
        #expect(WindowPresentation.prepare(app, offscreen: true))
        #expect(app.policy == .accessory)
        #expect(WindowPresentation.prepare(app, offscreen: false))
        #expect(app.policy == .regular)

        let panel = RecordingWindow(contentRect: .init(x: 0, y: 0, width: 200, height: 100),
                                    styleMask: .titled, backing: .buffered, defer: false)
        panel.isReleasedWhenClosed = false
        defer { panel.close() }
        WindowPresentation.show(panel, app: app, offscreen: true)
        #expect(!panel.requestedFront && app.activation == nil)
        WindowPresentation.show(panel, app: app, offscreen: false)
        #expect(panel.requestedFront && panel.resetResponder && app.activation == true)
        #expect(!panel.isVisible && !panel.isKeyWindow)
    }

    @Test func anEmptyNativeMenuReplacementRetiresThePreviousCommands() throws {
        _ = NSApplication.shared
        let menus = ApplicationMenus(title: "Editor") {}
        var commands = 0
        let owner = Element(id: 1, kind: .vstack) { _, _, _, _, _, _ in commands += 1 }
        let initial = try MenuSpec.decode("""
            {"generation":1,"menus":[{"title":"Tools","items":[
              {"title":"Export","id":"export","checked":false,"disabled":false}
            ]}]}
            """)
        menus.install(initial, for: owner)
        let original = try #require(menus.bar.item(withTitle: "Tools")?.submenu)
        original.performActionForItem(at: 0)
        #expect(commands == 1)
        // The native model accepts an absent list even though the wire decoder
        // requires a nonempty group. Never leave old targets enabled as a result.
        let empty = MenuSpec.Item(title: "Tools", id: nil, key: nil, modifiers: nil,
                                  disabled: nil, checked: nil, items: nil)
        menus.install(MenuSpec(generation: 2, menus: [empty]), for: owner)
        #expect(menus.bar.item(withTitle: "Tools")?.submenu?.numberOfItems == 0)
        original.performActionForItem(at: 0)
        #expect(commands == 1)
    }

    @Test func insetAppKitWindowCreatesContentBeforePresentation() throws {
        _ = NSApplication.shared
        let spec = try WindowSpec.decode(Data("""
            {"title":"Notes","width":800,"height":600,"minWidth":300,"minHeight":250,
             "appearance":"dark","trafficLights":"inset","background":16711680,"host":"appkit"}
            """.utf8))
        let app = Application()
        let owner = Delegate()
        let tree = Tree { _, _, _, _, _, _ in }
        var closed = 0
        let panel = WindowPresentation.make(spec, tree: tree, delegate: owner, notice: Notice(),
                                             finishLaunching: true, app: app, offscreen: true) { closed += 1 }
        defer { tree.dispose(); panel.close() }
        #expect(app.mainMenu === app.menuAtLaunch && app.mainMenu === tree.menus?.bar)
        let menu = try #require(app.mainMenu?.item(withTitle: "Window")?.submenu)
        menu.performActionForItem(at: 0)
        #expect(closed == 1)
        #expect(panel.delegate === owner)
        #expect(panel.title == "Notes" && panel.titleVisibility == .hidden)
        #expect(panel.toolbar?.identifier == "ForeignViewsInset" && panel.toolbarStyle == .unified)
        #expect(panel.titlebarSeparatorStyle == .none && panel.appearance?.name == .darkAqua)
        #expect(panel.backgroundColor.usingColorSpace(.sRGB)?.redComponent == 1)
        #expect(panel.contentMinSize == NSSize(width: 300, height: 250))
        let content = try #require(tree.content)
        #expect(panel.contentViewController === content.owner && panel.contentView === content)
        #expect(content.bounds.size == NSSize(width: 800, height: 600))
        #expect(!panel.canBecomeKey && !panel.canBecomeMain && !panel.isRestorable)
        #expect(!panel.isVisible && !panel.isReleasedWhenClosed)
    }

    @Test func swiftUIWindowDefaultsToTheRequestedSizeAndLightAppearance() throws {
        _ = NSApplication.shared
        let app = Application()
        let owner = Delegate()
        let tree = Tree { _, _, _, _, _, _ in }
        let spec = try WindowSpec.decode(Data(#"{"title":"Notes","width":640,"height":450}"#.utf8))
        // Construction centers the window but only show() may order it in.
        let panel = WindowPresentation.make(spec, tree: tree, delegate: owner, notice: Notice(),
                                             finishLaunching: false, app: app, offscreen: false) {}
        defer { tree.dispose(); panel.close() }
        #expect(!panel.isVisible && !panel.isKeyWindow)
        #expect(app.menuAtLaunch == nil && app.mainMenu === tree.menus?.bar)
        #expect(panel.contentMinSize == NSSize(width: 640, height: 450))
        #expect(panel.toolbar == nil && panel.appearance?.name == .aqua)
        let host = try #require(panel.contentView as? NSHostingView<SceneHost>)
        #expect(host.safeAreaRegions.isEmpty && tree.content == nil)
    }

    @Test func rejectsNonpositiveWindowSizes() {
        for key in ["width", "height", "minWidth", "minHeight"] {
            var spec = ["title": "Notes", "width": 800, "height": 600] as [String: Any]
            spec[key] = 0
            #expect(throws: WireError.self) {
                try WindowSpec.decode(JSONSerialization.data(withJSONObject: spec))
            }
        }
    }
}
