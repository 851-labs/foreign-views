import SwiftUI
import Testing
@testable import ForeignViewsNative

struct StyleTests {
    @Test @MainActor func insetsMatchPerEdgePadding() throws {
        let sink: ElementSink = { _, _, _, _, _, _ in }
        let accent = Element(id: 1, kind: .vstack, props: Props(width: 44, height: 16, background: 0x58ccaa), sink: sink)
        var props = Props(width: 83, height: 41, align: "leading", alignY: "top")
        props.insetX = 7
        props.top = 5
        props.bottom = 3
        let row = Element(id: 2, kind: .hstack, children: [accent], sink: sink)

        func pixels(_ content: some View) throws -> Data {
            let renderer = ImageRenderer(content: content)
            renderer.scale = 2
            let bytes = try #require(renderer.cgImage?.dataProvider?.data)
            return bytes as Data
        }
        for direction in [LayoutDirection.leftToRight, .rightToLeft] {
            for edge in [nil, 13.0, 0, 2.5] as [CGFloat?] {
                props.leading = edge
                props.trailing = edge.map { $0 + 2 }
                row.props = props
                let actual = NativeView(element: row).environment(\.layoutDirection, direction)
                let reference = HStack { NativeView(element: accent) }
                    .padding(.leading, edge ?? 7).padding(.trailing, props.trailing ?? 7)
                    .padding(.top, 5).padding(.bottom, 3)
                    .frame(width: 83, height: 41, alignment: .topLeading)
                    .environment(\.layoutDirection, direction)
                let expected = try pixels(reference)
                #expect(try pixels(actual) == expected)
            }
        }
    }

    #if DEBUG
    @Test @MainActor func inspectorKeepsSpacersFlexible() throws {
        let sink: ElementSink = { _, _, _, _, _, _ in }
        func image(vertical: Bool, inspect: Bool) throws -> Data {
            let leading = Element(id: 1, kind: .vstack,
                                  props: Props(width: 20, height: 20, background: 0xcc0000), sink: sink)
            let gap = Element(id: 2, kind: .spacer, sink: sink)
            let trailing = Element(id: 3, kind: .vstack,
                                   props: Props(width: 20, height: 20, background: 0x0000cc), sink: sink)
            let root = Element(id: 4, kind: vertical ? .vstack : .hstack,
                               props: Props(width: vertical ? 20 : 180, height: vertical ? 180 : 20, spacing: 0),
                               children: [leading, gap, trailing], sink: sink)
            for element in root.children + [root] { element.inspecting = inspect }
            let rendered = ImageRenderer(content: NativeView(element: root))
            let bytes = try #require(rendered.cgImage?.dataProvider?.data)
            return bytes as Data
        }
        for vertical in [false, true] {
            let standard = try image(vertical: vertical, inspect: false)
            let inspected = try image(vertical: vertical, inspect: true)
            #expect(standard == inspected)
        }
    }
    #endif

    @Test func shortcutKeysAndModifiers() throws {
        let reply = try #require(Props(shortcut: "Cmd + Shift + R").keyboardShortcut)
        #expect(reply.key == "r")
        #expect(reply.modifiers == [.command, .shift])
        #expect(Props(shortcut: "cmd+=").keyboardShortcut?.key == "=")
        #expect(Props(shortcut: "cmd+-").keyboardShortcut?.key == "-")
        #expect(Props(shortcut: "ctrl+alt+left").keyboardShortcut?.modifiers == [.control, .option])
        let escape = try #require(Props(shortcut: "escape").keyboardShortcut)
        #expect(escape.key == .escape)
        #expect(escape.modifiers.isEmpty)
        #expect(Props(shortcut: "cmd+").keyboardShortcut == nil)
        #expect(Props(shortcut: "cmd+invalid").keyboardShortcut == nil)
        #expect(Props(shortcut: "mystery+x").keyboardShortcut == nil)
    }

    @Test func motionObservesStyleChangesOnly() {
        let initial = Props(width: 100, text: "Before", offsetX: 3, animation: "spring",
                            duration: 0.4, bounceAmount: 0.15)
        #expect(initial.nativeAnimation == .spring(duration: 0.4, bounce: 0.15))
        var changed = initial
        changed.text = "After"
        changed.pixels = Data([1, 2, 3])
        #expect(MotionTarget(changed) == MotionTarget(initial))
        changed.width = 120
        #expect(MotionTarget(changed) != MotionTarget(initial))
        changed.width = 100
        changed.background = 0xFAD45C
        #expect(MotionTarget(changed) != MotionTarget(initial))
        changed.background = nil
        changed.offsetX = 42
        #expect(MotionTarget(changed) != MotionTarget(initial))

        let legacy = Props(width: 50, fade: 0.25)
        #expect(legacy.nativeAnimation == .easeInOut(duration: 0.25))
        #expect(MotionTarget(legacy) == MotionTarget(Props(width: 40, fade: 0.25)))
        #expect(MotionTarget(legacy) != MotionTarget(Props(width: 50, opacity: 0.4, fade: 0.25)))
        #expect(Props().nativeAnimation == nil)
        #expect(Props(animation: "spring", duration: 0).nativeAnimation == nil)
    }

    @Test func messageTailMirrorsInOffsetFrames() {
        let rect = CGRect(x: 40, y: 20, width: 210, height: 60)
        let start = MessageBubble(radius: 16, leading: true).path(in: rect)
        let end = MessageBubble(radius: 16, leading: false).path(in: rect)
        let center = CGPoint(x: rect.midX, y: rect.midY)
        let left = CGPoint(x: rect.minX + 9, y: rect.maxY + 2)
        let right = CGPoint(x: rect.maxX - 9, y: rect.maxY + 2)
        #expect(start.contains(center) && end.contains(center))
        #expect(start.contains(left) && !end.contains(left))
        #expect(end.contains(right) && !start.contains(right))
        #expect(!end.contains(CGPoint(x: rect.maxX, y: rect.minY)))
        #expect(end.boundingRect.maxY < rect.maxY + 6)
    }

    @Test @MainActor func imageDataIsLocalAndCached() throws {
        let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        let image = try #require(EmbeddedImage.decode(png))
        #expect(image.width == 1 && image.height == 1)
        #expect(EmbeddedImage.decode(png) === image)
        #expect(EmbeddedImage.decode("data:image/png;base64," + png)?.width == 1)
        #expect(EmbeddedImage.decode("data:text/plain;base64," + png) == nil)
        #expect(EmbeddedImage.decode("data:image/png;base64,!broken!") == nil)
        #expect(EmbeddedImage.decode("https://example.org/image.png") == nil)
        #expect(EmbeddedImage.decode("file:///tmp/image.png") == nil)
    }

    @Test @MainActor func appliesBubbleAndTextLayoutWithoutAWindow() throws {
        let props = Props(width: 144, height: 54, size: 13, weight: "semibold", text: "Two lines\nof text",
                          background: 0x314447, radius: 14, tail: "trailing", textAlign: "center", lineSpacing: 3)
        let element = Element(id: 1, kind: .text, props: props) { _, _, _, _, _, _ in }
        let renderer = ImageRenderer(content: NativeView(element: element))
        renderer.scale = 2
        let image = try #require(renderer.cgImage)
        #expect(image.width == 288 && image.height == 108)
    }

    @Test @MainActor func exactLineHeightWorksAboveAndBelowTheSystemDefault() {
        for (size, height) in [(12.0, 13.0), (15.0, 18.0)] {
            let props = Props(size: size, text: "Line one\nLine two\nLine three", lineHeight: height)
            let text = Element(id: 1, kind: .text, props: props) { _, _, _, _, _, _ in }
            let host = NSHostingView(rootView: NativeView(element: text))
            #expect(abs(host.fittingSize.height - CGFloat(height * 3)) < 0.001)
        }
    }

    @Test @MainActor func multilineEditorKeepsItsViewportAsTextGrows() {
        let props = Props(width: 240, height: 100, size: 14, label: "Body", multiline: true)
        let field = Element(id: 1, kind: .field, props: props) { _, _, _, _, _, _ in }
        let host = NSHostingView(rootView: NativeView(element: field))
        let size = CGSize(width: 240, height: 100)
        #expect(host.fittingSize == size)
        let value = String(repeating: "Sample text\n", count: 25)
        field.binding(\.text, fallback: "").wrappedValue = value
        #expect(field.props.text == value)
        #expect(host.fittingSize == size)
    }

    @Test @MainActor func toolbarAndContextMenuLayout() {
        let sink: ElementSink = { _, _, _, _, _, _ in }
        let item = Element(id: 1, kind: .button, props: Props(label: "Unread", selected: true), sink: sink)
        let menu = Element(id: 2, kind: .menu, props: Props(width: 36, height: 36, label: "Filter",
                           icon: "line.3.horizontal.decrease", variant: "plain"), children: [item], sink: sink)
        let control = NSHostingView(rootView: NativeView(element: menu))
        #expect(control.fittingSize == CGSize(width: 36, height: 36))

        let context = Element(id: 3, kind: .menu, props: Props(label: "Actions", variant: "context"),
                              children: [item], sink: sink)
        let content = Element(id: 4, kind: .text, props: Props(width: 128, height: 32, text: "Mail"), sink: sink)
        let action = Element(id: 5, kind: .action, props: Props(spacing: 12, label: "Open"),
                             children: [content, context], sink: sink)
        let row = NSHostingView(rootView: NativeView(element: action))
        #expect(row.fittingSize == CGSize(width: 128, height: 32))
    }
}
