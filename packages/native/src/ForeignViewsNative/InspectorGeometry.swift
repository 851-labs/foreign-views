#if DEBUG
import AppKit
import SwiftUI

extension Tree {
    /// Rectangles are in points from the upper left of the window content.
    /// SwiftUI reports within its nearest hosting view, which may itself be
    /// a descendant of an AppKit split view or scroll view.
    func geometry(in content: NSView, id: UInt32, point: CGPoint?) -> (UInt32, CGRect)? {
        guard root.inspecting, point != nil || elements[id] != nil else { return nil }
        let window = CGRect(origin: .zero, size: content.bounds.size)
        if let point, !window.contains(point) { return nil }
        func frame(_ rect: CGRect, of view: NSView) -> CGRect {
            let local = view.convert(rect, to: content)
            let y = content.isFlipped ? local.minY - content.bounds.minY : content.bounds.maxY - local.maxY
            return CGRect(x: local.minX - content.bounds.minX, y: y, width: local.width, height: local.height)
        }
        // Arranged children are visited in reverse paint order. This is a
        // layout query, not a model of arbitrary paths or gesture recognizers.
        func visit(_ node: Element, origin: CGPoint) -> (UInt32, CGRect)? {
            guard node.live, node.props.hidden != true else { return nil }
            if point != nil && node.props.opacity == 0 { return nil }
            var offset = origin
            var bounds: CGRect?
            if node === root { bounds = window }
            else if let view = node.projection?.view {
                guard (view === content || view.isDescendant(of: content)), !view.isHiddenOrHasHiddenAncestor else { return nil }
                let projected = frame(view.bounds, of: view)
                bounds = projected
                if let point, !frame(view.visibleRect, of: view).contains(point) { return nil }
                if view is NSHostingView<NativeView> { offset = projected.origin }
            } else if let value = node.measuredFrame {
                bounds = value.offsetBy(dx: offset.x, dy: offset.y)
            }
            if let rect = bounds, rect.isNull || rect.isInfinite || !rect.minX.isFinite || !rect.minY.isFinite {
                bounds = nil
            }
            if point == nil, node.id == id { return bounds.map { (node.id, $0) } }
            if let point, let rect = bounds {
                if (node.kind == .scroll || node.kind == .list) && !rect.contains(point) { return nil }
                if (node.kind == .action || node.kind == .button) && rect.contains(point) { return (node.id, rect) }
            }
            for child in node.children.reversed() {
                if let found = visit(child, origin: offset) { return found }
            }
            if let point, let rect = bounds, rect.contains(point), node.kind != .spacer { return (node.id, rect) }
            return nil
        }
        return visit(root, origin: .zero)
    }
}
#endif
