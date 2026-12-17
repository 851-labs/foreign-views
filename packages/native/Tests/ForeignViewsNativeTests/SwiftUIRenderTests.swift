import AppKit
import SwiftUI
import Testing
import WebKit
@testable import ForeignViewsNative

/// These views receive local accessibility actions in an unordered NSWindow.
/// No input is posted to the desktop and no menu is opened.
@MainActor private final class RenderScene {
    let window: NSWindow
    private var next: UInt32 = 0
    private(set) var events: [(id: UInt32, event: UInt32, value: Double, second: Double, bytes: UInt32)] = []

    init(_ width: CGFloat = 420, _ height: CGFloat = 280) {
        _ = NSApplication.shared
        let bounds = NSRect(x: 0, y: 0, width: width, height: height)
        window = WindowPresentation.hiddenWindow(rect: bounds, style: .borderless)
        window.isReleasedWhenClosed = false
        window.appearance = NSAppearance(named: .aqua)
    }

    func node(_ kind: Kind, _ props: Props = Props(), _ children: [Element] = []) -> Element {
        next += 1
        return Element(id: next, kind: kind, props: props, children: children) { [weak self] id, event, value, second, _, bytes in
            self?.events.append((id, event, value, second, bytes))
        }
    }

    func mount(_ view: some View) {
        let host = NSHostingView(rootView: view.environment(\.accessibilityEnabled, true))
        host.safeAreaRegions = []
        window.contentView = host
        layout()
    }

    func layout() {
        window.layoutIfNeeded()
        window.contentView?.layoutSubtreeIfNeeded()
    }

    func close() {
        #expect(!window.isVisible && !window.isKeyWindow && !window.canBecomeKey && !window.canBecomeMain)
        window.contentView = nil
        window.close()
    }

    func view<T: NSView>(_ type: T.Type) -> T? {
        func find(_ node: NSView) -> T? {
            if let result = node as? T { return result }
            for child in node.subviews {
                if let result = find(child) { return result }
            }
            return nil
        }
        return window.contentView.flatMap(find)
    }

    func control(_ label: String? = nil, role: NSAccessibility.Role? = nil) -> AnyObject? {
        func find(_ node: AnyObject) -> AnyObject? {
            let value: Any? = node.accessibilityValue?()
            if role == nil || node.accessibilityRole?() == role {
                guard let label else { return node }
                if node.accessibilityLabel?() == label || (value as? String) == label ||
                    (value as? NSAttributedString)?.string == label { return node }
            }
            for child in node.accessibilityChildren?() ?? [] {
                if let result = find(child as AnyObject) { return result }
            }
            return nil
        }
        return window.contentView.flatMap(find)
    }

    func wait(sourceLocation: SourceLocation = #_sourceLocation, until ready: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(8)
        while true {
            layout()
            if ready() { return }
            try #require(ContinuousClock.now < deadline, "The native view did not update.", sourceLocation: sourceLocation)
            try await Task.sleep(for: .milliseconds(10))
        }
    }
}

@Suite(.serialized) @MainActor struct SwiftUIRenderTests {
    @Test func buttonsActionsAndNoticeUseTheMountedTargets() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let plain = scene.node(.button, Props(label: "Pin", variant: "plain", selected: true))
        let icon = scene.node(.button, Props(label: "Add", icon: "plus", large: true, prominent: true, tint: 0x275aae))
        let open = scene.node(.action, Props(label: "Open folder"), [scene.node(.text, Props(text: "Folder"))])
        let root = scene.node(.vstack, Props(spacing: 6), [
            plain, icon, open, scene.node(.button, Props(label: "Save")),
            scene.node(.button, Props(label: "Delete", disabled: true, variant: "borderless")),
        ])
        let notice = Notice()
        scene.mount(SceneHost(root: root, notice: notice))
        try await scene.wait { scene.control("Open folder") != nil }
        for target in [plain, icon, open] {
            let name = try #require(target.props.label)
            let item = try #require(scene.control(name, role: .button))
            #expect(item.accessibilityPerformPress?() == true)
        }
        #expect(scene.events.map(\.id) == [plain.id, icon.id, open.id])
        #expect(scene.events.allSatisfy { $0.event == EventID.press.rawValue })
        #expect(scene.control("Save", role: .button) != nil)
        #expect(scene.control("Delete", role: .button)?.isAccessibilityEnabled?() == false)
        #expect(scene.control("Dismiss") == nil)
        notice.message = "Could not load the selection."
        try await scene.wait { scene.control("Dismiss", role: .button) != nil }
        #expect(scene.control(notice.message) != nil)
        let dismiss = try #require(scene.control("Dismiss", role: .button))
        #expect(dismiss.accessibilityPerformPress?() == true)
        try await scene.wait { notice.message.isEmpty && scene.control("Dismiss") == nil }
        #expect(scene.events.count == 3)
    }

    @Test func pressResignsTheCurrentEditorBeforeDispatch() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let field = scene.node(.field, Props(width: 200, label: "Draft", text: "In progress"))
        var current: NSWindow?
        var received = false
        let save = Element(id: 2, kind: .button, props: Props(label: "Save")) { _, kind, _, _, _, _ in
            #expect(kind == EventID.press.rawValue)
            #expect(current?.firstResponder as? NSTextView == nil)
            received = true
        }
        scene.mount(VStack {
            NativeField(element: field)
            NativeButton(element: save, endEditing: EndEditing(window: { current }))
        })
        try await scene.wait { scene.control("Save") != nil }
        let editor = try #require(scene.view(NSTextField.self))
        current = scene.window
        defer { current = nil }
        try #require(scene.window.makeFirstResponder(editor))
        try #require(scene.window.firstResponder is NSTextView)
        #expect(scene.control("Save", role: .button)?.accessibilityPerformPress?() == true)
        #expect(received && editor.currentEditor() == nil)
    }

    @Test func menuCommandsFilterChildrenAndRespectSelection() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let flag = scene.node(.button, Props(label: "Flagged", icon: "flag", selected: true))
        let next = scene.node(.button, Props(label: "Next", shortcut: "cmd+n"))
        let submenu = scene.node(.menu, Props(label: "Options", disabled: true), [next])
        let menu = scene.node(.menu, Props(label: "Filter", prominent: true), [
            flag, scene.node(.divider), next, submenu,
            scene.node(.button, Props(label: "Hidden", hidden: true)),
            scene.node(.text, Props(text: "Unexpected text")),
        ])
        // Mount the same command content directly to exercise native controls
        // without invoking AppKit's modal tracking loop.
        scene.mount(VStack { MenuItems(element: menu) })
        try await scene.wait { scene.control("Next") != nil }
        #expect(scene.control("Hidden") == nil && scene.control("Unexpected text") == nil)
        let toggle = try #require(scene.control("Flagged"))
        let checked: Any? = toggle.accessibilityValue?()
        #expect((checked as? NSNumber)?.boolValue == true)
        #expect(toggle.accessibilityPerformPress?() == true)
        #expect(scene.control("Next", role: .button)?.accessibilityPerformPress?() == true)
        #expect(scene.events.map(\.id) == [flag.id, next.id])
        #expect(scene.events.allSatisfy { $0.event == EventID.press.rawValue })
        #expect(flag.props.selected == true)
        #expect(scene.control(role: .menuButton)?.isAccessibilityEnabled?() == false)
        scene.mount(NativeView(element: menu))
        try await scene.wait { scene.control(role: .menuButton)?.isAccessibilityEnabled?() == true }
        #expect(scene.control("Hidden") == nil)
    }

    @Test func textEntryPreservesValueOnFocusChangesAndSubmitsOnce() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let field = scene.node(.field, Props(width: 240, label: "Search", text: "hello", variant: "rounded", focusToken: 1))
        scene.mount(NativeView(element: field))
        try await scene.wait { scene.view(NSTextField.self)?.stringValue == "hello" }
        let editor = try #require(scene.view(NSTextField.self))
        #expect(editor.isEditable)
        field.props.focusToken = 0
        field.props.text = "updated"
        try await scene.wait { editor.stringValue == "updated" }
        #expect(scene.view(NSTextField.self) === editor && scene.events.isEmpty)
        field.props.focusToken = 2
        scene.layout()
        #expect(editor.sendAction(editor.action, to: editor.target))
        try await scene.wait { !scene.events.isEmpty }
        #expect(scene.events.map(\.event) == [EventID.submit.rawValue])
        #expect(scene.events.first?.id == field.id)
        #expect(field.props.text == "updated")
    }

    @Test func toggleAndSliderEmitTheValuesTheyStore() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let enabled = scene.node(.toggle, Props(label: "Enabled", checked: false))
        let level = scene.node(.slider, Props(width: 160, label: "Volume", min: 1, max: 8, value: 3, tint: 0x0c8331))
        scene.mount(NativeView(element: scene.node(.vstack, Props(), [enabled, level])))
        try await scene.wait { scene.control("Volume") != nil }
        let toggle = try #require(scene.control(role: .button))
        _ = toggle.accessibilityPerformPress?()
        #expect(enabled.props.checked == true)
        #expect(scene.control("Volume", role: .slider)?.accessibilityPerformIncrement?() == true)
        let value = try #require(level.props.value)
        #expect(value > 3 && value <= 8)
        #expect(scene.events.map(\.id) == [enabled.id, level.id])
        #expect(scene.events.map(\.event) == [EventID.toggle.rawValue, EventID.slider.rawValue])
        #expect(scene.events.map(\.value) == [1, value])
    }
}

extension SwiftUIRenderTests {
    @Test func optionalLabelsCanArriveAfterTheControlsMount() async throws {
        let scene = RenderScene(360, 420)
        defer { scene.close() }
        let field = scene.node(.field, Props(width: 160, text: "draft"))
        let editor = scene.node(.field, Props(width: 160, height: 60, text: "notes", multiline: true))
        let plain = scene.node(.button, Props(width: 90, height: 24, prominent: true))
        let action = scene.node(.action, Props(), [scene.node(.text, Props(text: "Pending"))])
        let menu = scene.node(.menu, Props(icon: "ellipsis", prominent: true, tint: 0xa02343),
                              [scene.node(.button), scene.node(.button, Props(icon: "folder"))])
        let toggle = scene.node(.toggle, Props(tint: 0x238664))
        let slider = scene.node(.slider, Props(width: 160))
        let root = scene.node(.vstack, Props(spacing: 4), [field, editor, plain, action, menu, toggle, slider])
        scene.mount(VStack {
            NativeView(element: root)
            MenuItems(element: menu)
        })
        try await scene.wait { scene.control(role: .slider) != nil && scene.view(NSTextField.self) != nil }
        #expect(scene.view(NSTextField.self)?.stringValue == "draft")
        #expect(scene.control(role: .menuButton) != nil)
        #expect(scene.control(role: .slider)?.accessibilityPerformIncrement?() == true)
        #expect((slider.props.value ?? 0) > 0 && (slider.props.value ?? 0) <= 1)
        for (element, title) in [(field, "Entry"), (editor, "Notes"), (plain, "Save"), (action, "Open"),
                                 (menu, "More"), (menu.children[0], "Copy"), (menu.children[1], "Reveal")] {
            element.props.label = title
        }
        try await scene.wait { scene.control("Reveal") != nil }
        #expect(scene.control("Copy", role: .button) != nil)
        #expect(scene.control("Open", role: .button) != nil)
        #expect(scene.control("Save", role: .button) != nil)
        #expect(field.props.text == "draft" && editor.props.text == "notes")
        #expect(scene.events.map(\.id) == [slider.id])
    }

    @Test func scrollTokenMovesBackToTheBottomAfterManualScrolling() async throws {
        let scene = RenderScene(200, 100)
        defer { scene.close() }
        let rows = (0..<20).map { scene.node(.text, Props(height: 20, text: "Line \($0)")) }
        let content = scene.node(.scroll, Props(spacing: 0, align: "leading", indicator: false, lazy: false, scrollToEnd: 1), rows)
        scene.mount(NativeView(element: content))
        try await scene.wait { scene.view(NSScrollView.self)?.documentView?.bounds.height == 400 }
        let scroll = try #require(scene.view(NSScrollView.self))
        func atEnd() -> Bool { abs(scroll.documentVisibleRect.maxY - 400) < 1 }
        try await scene.wait { atEnd() }
        scroll.contentView.scroll(to: .zero)
        scroll.reflectScrolledClipView(scroll.contentView)
        #expect(!atEnd())
        content.props.scrollToEnd = 2
        try await scene.wait { atEnd() }
        #expect(scene.view(NSScrollView.self) === scroll)
        #expect(scene.events.isEmpty)
        content.props.scrollToEnd = nil
        content.props.indicator = nil
        content.props.lazy = true
        content.props.align = "trailing"
        try await scene.wait {
            scene.view(NSScrollView.self)?.documentVisibleRect.minY == 0 &&
                scene.view(NSScrollView.self)?.documentView?.bounds.height == 400
        }
        #expect(scene.events.isEmpty)
    }

    @Test func listRequestsTheCurrentPageWhenWindowingStarts() async throws {
        let scene = RenderScene(180, 120)
        defer { scene.close() }
        let rows = (0..<8).map { scene.node(.text, Props(text: "Row \($0)")) }
        let list = scene.node(.list, Props(rowHeight: 20, itemCount: 8), rows)
        scene.mount(NativeView(element: list))
        try await scene.wait { scene.view(NSScrollView.self)?.documentView?.bounds.height == 160 }
        #expect(scene.events.isEmpty)
        list.props.itemCount = 500
        list.props.first = 0
        try await scene.wait { !scene.events.isEmpty }
        let request = try #require(scene.events.first)
        #expect(request.id == list.id && request.event == EventID.range.rawValue)
        #expect(request.value == 0 && request.second == 64)
    }
}

extension SwiftUIRenderTests {
    private func bitmap(_ element: Element) throws -> NSBitmapImageRep {
        let renderer = ImageRenderer(content: NativeView(element: element))
        renderer.scale = 1
        return NSBitmapImageRep(cgImage: try #require(renderer.cgImage))
    }

    private func pixel(_ image: NSBitmapImageRep, _ x: Int, _ y: Int) throws -> NSColor {
        try #require(image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB))
    }

    @Test func gradientsUseTheirAxisAndMeshCoordinates() throws {
        let scene = RenderScene()
        defer { scene.close() }
        let strip = scene.node(.gradient, Props(width: 60, height: 60, colors: [0xff0000, 0x0000ff]))
        let across = try bitmap(strip)
        #expect(try pixel(across, 3, 30).redComponent > 0.8)
        #expect(try pixel(across, 57, 30).blueComponent > 0.8)
        strip.props.vertical = true
        let down = try bitmap(strip)
        #expect(try pixel(down, 30, 3).redComponent > 0.8)
        #expect(try pixel(down, 30, 57).blueComponent > 0.8)
        strip.props.colors = nil
        let empty = try bitmap(strip)
        #expect(try pixel(empty, 30, 30).alphaComponent == 0)

        let grid: [Float] = [0, 0, 1, 0, 0, 1, 1, 1]
        let mesh = scene.node(.mesh, Props(width: 60, height: 60, columns: 2,
            coordinates: grid.flatMap { [$0, 0, 0, 0] }, colors: [0xff0000, 0x00ff00, 0x0000ff, 0xffffff]))
        let surface = try bitmap(mesh)
        #expect(try pixel(surface, 3, 3).redComponent > 0.8)
        #expect(try pixel(surface, 57, 3).greenComponent > 0.8)
        #expect(try pixel(surface, 3, 57).blueComponent > 0.8)
    }

    @Test func borderAndBubbleHaveDistinctEdges() throws {
        let scene = RenderScene()
        defer { scene.close() }
        let box = scene.node(.vstack, Props(width: 96, height: 42, background: 0x0022bb, border: 0xff1100))
        let outline = try bitmap(box)
        #expect(try pixel(outline, 0, 20).redComponent > 0.8)
        #expect(try pixel(outline, 4, 20).blueComponent > 0.6)
        box.props.tail = "leading"
        let bubble = try bitmap(box)
        #expect(try pixel(bubble, 0, 0).alphaComponent < 0.1)
        #expect(try pixel(bubble, 48, 21).blueComponent > 0.6)
        #expect(try pixel(bubble, 48, 0).redComponent > 0.25)
    }

    @Test func materialAndImageRowsUpdateTheirContentInPlace() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        let icon = scene.node(.symbol, Props(width: 25, height: 32))
        let picture = scene.node(.image, Props(width: 32, height: 32, accessible: "Thumbnail"))
        let value = scene.node(.text, Props(width: 64, height: 32, numeric: true))
        let row = scene.node(.hstack, Props(height: 32, spacing: 2, material: "sidebar"),
                             [icon, scene.node(.divider, Props(vertical: true)), picture, value])
        let root = scene.node(.root, Props(), [scene.node(.vstack, Props(), [row, scene.node(.divider)])])
        scene.mount(NativeView(element: root))
        try await scene.wait { scene.view(NSVisualEffectView.self)?.material == .sidebar }
        let background = try #require(scene.view(NSVisualEffectView.self))
        #expect(background.blendingMode == .behindWindow)
        icon.props.icon = "folder"
        picture.props.source = png
        picture.props.fit = "fill"
        value.props.text = "42"
        row.props.material = "headerView"
        try await scene.wait { background.material == .headerView && scene.control("42") != nil }
        #expect(background.blendingMode == .withinWindow)
        #expect(scene.control("Thumbnail") != nil)
        #expect(scene.events.isEmpty)
    }

    @Test func toolbarDeclarationsDoNotDuplicateTheirChildrenInTheScene() async throws {
        let scene = RenderScene()
        defer { scene.close() }
        let toolbar = scene.node(.toolbar, Props(), [scene.node(.button, Props(label: "New item"))])
        let body = scene.node(.text, Props(text: "Recent items"))
        scene.mount(NativeView(element: scene.node(.vstack, Props(), [toolbar, body])))
        try await scene.wait { scene.control("Recent items") != nil }
        #expect(scene.control("New item") == nil)
        #expect(scene.events.isEmpty)
    }

    @Test func webAndPausedMetalSurfacesMountWithTheirOwnContent() async throws {
        let scene = RenderScene(240, 120)
        defer { scene.close() }
        let html = scene.node(.web, Props(width: 120, height: 120, html: "<title>Offline preview</title>"))
        let shader = "fragment float4 fvFragment(FVVertex v [[stage_in]]) { return float4(0,1,0,1); }"
        let metal = scene.node(.metal, Props(width: 120, height: 120, shader: shader, paused: true))
        scene.mount(NativeView(element: scene.node(.hstack, Props(spacing: 0), [html, metal])))
        try await scene.wait { scene.view(WKWebView.self)?.title == "Offline preview" }
        let web = try #require(scene.view(WKWebView.self))
        #expect(!web.configuration.websiteDataStore.isPersistent)
        #expect(!web.configuration.preferences.javaScriptCanOpenWindowsAutomatically)
        let canvas = try #require(scene.view(ForeignViewsNative.Canvas.self))
        #expect(canvas.isPaused && canvas.bounds.width == 120)
        let driver = try #require(canvas.delegate as? MetalSurface.Driver)
        #if DEBUG
        let image = NSBitmapImageRep(cgImage: try driver.preview(size: CGSize(width: 16, height: 16)))
        #expect(try pixel(image, 8, 8).greenComponent > 0.95)
        #endif
        // Successful compilation clears the shader error with an empty message.
        #expect(scene.events.map(\.id) == [metal.id])
        #expect(scene.events.first?.event == EventID.error.rawValue && scene.events.first?.bytes == 0)
    }
}
