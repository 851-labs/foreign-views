#if DEBUG
import AppKit
import Testing
@testable import ForeignViewsNative

@MainActor struct InspectorGeometryTests {
    private final class FlippedView: NSView {
        override var isFlipped: Bool { true }
    }

    @Test func hostFramesUseTopLeftCoordinatesAndClipDescendants() throws {
        _ = NSApplication.shared
        let tree = Tree { _, _, _, _, _, _ in }
        defer { tree.dispose() }
        try apply(packet(create(1, .text, [text("Title")]), create(2, .vstack, [], [1]),
                         splice(0, 0, 0, [2])), to: tree)
        let parent = try #require(tree.elements[2])
        let child = try #require(tree.elements[1])
        let host = parent.project().view
        host.clipsToBounds = true
        let size = CGRect(x: 0, y: 0, width: 400, height: 300)
        let content = NSView(frame: size)
        #expect(tree.geometry(in: content, id: 0, point: nil) == nil)
        tree.root.inspecting = true
        #expect(tree.geometry(in: content, id: 0, point: nil)?.1 == size)
        #expect(tree.geometry(in: content, id: 99, point: nil) == nil)
        #expect(tree.geometry(in: content, id: 0, point: CGPoint(x: -1, y: 25)) == nil)

        for surface in [content, FlippedView(frame: size)] {
            surface.bounds.origin = CGPoint(x: 10, y: 20)
            surface.addSubview(host)
            host.frame = CGRect(x: 40, y: 70, width: 150, height: 100)
            let top: CGFloat = surface.isFlipped ? 50 : 150
            child.measuredFrame = CGRect(x: 5, y: 7, width: 20, height: 16)
            let bounds = CGRect(x: 35, y: top + 7, width: 20, height: 16)
            #expect(tree.geometry(in: surface, id: 1, point: nil)?.1 == bounds)
            let point = CGPoint(x: bounds.midX, y: bounds.midY)
            #expect(tree.geometry(in: surface, id: 0, point: point)?.0 == 1)
            child.measuredFrame = CGRect(x: 180, y: 7, width: 20, height: 16)
            #expect(tree.geometry(in: surface, id: 0, point: CGPoint(x: 212, y: top + 8))?.0 == 0)
            host.isHidden = true
            #expect(tree.geometry(in: surface, id: 2, point: nil) == nil)
            host.isHidden = false
            host.removeFromSuperview()
            #expect(tree.geometry(in: surface, id: 1, point: nil) == nil)
        }
    }

    @Test func pickingRespectsPaintOrderControlsAndScrollClipping() throws {
        let tree = Tree { _, _, _, _, _, _ in }
        defer { tree.dispose() }
        tree.root.inspecting = true
        try apply(packet(create(1, .text), create(2, .text), create(3, .action, [], [2]),
                         create(4, .scroll, [], [3]), create(5, .spacer),
                         splice(0, 0, 0, [1, 4, 5])), to: tree)
        let content = NSView(frame: CGRect(x: 0, y: 0, width: 200, height: 200))
        let bounds = CGRect(x: 10, y: 10, width: 80, height: 80)
        for node in tree.root.children { node.measuredFrame = bounds }
        let action = try #require(tree.elements[3])
        action.measuredFrame = bounds
        action.children[0].measuredFrame = bounds
        let scroll = try #require(tree.elements[4])
        let point = CGPoint(x: 60, y: 60)
        func hit() -> UInt32? { tree.geometry(in: content, id: 0, point: point)?.0 }

        #expect(hit() == 3)
        action.props.opacity = 0
        #expect(hit() == 4)
        #expect(tree.geometry(in: content, id: 3, point: nil)?.1 == bounds)
        action.props.opacity = 1
        scroll.measuredFrame = CGRect(x: 0, y: 0, width: 20, height: 20)
        #expect(hit() == 1)
        scroll.measuredFrame = .infinite
        #expect(tree.geometry(in: content, id: 4, point: nil) == nil)
        scroll.props.hidden = true
        #expect(hit() == 1)
        #expect(tree.geometry(in: content, id: 3, point: nil) == nil)
    }
}
#endif
