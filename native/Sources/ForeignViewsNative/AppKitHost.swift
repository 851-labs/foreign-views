import ForeignViewsModules
import AppKit
import MetalKit
import SwiftUI

/// AppKit owns the content view in imperative windows. No SwiftUI hierarchy is
/// created unless a SwiftUI child is actually mounted.
@MainActor final class WindowContent: NSView {
    private weak var current: NSView?
    func install(_ child: NSView?) {
        if current === child { return }
        current?.removeFromSuperview()
        current = child
        guard let child else { return }
        child.translatesAutoresizingMaskIntoConstraints = false
        addSubview(child)
        NSLayoutConstraint.activate([
            child.leadingAnchor.constraint(equalTo: leadingAnchor),
            child.trailingAnchor.constraint(equalTo: trailingAnchor),
            child.topAnchor.constraint(equalTo: topAnchor),
            child.bottomAnchor.constraint(equalTo: bottomAnchor),
        ])
    }
}

// A retained projection exists only when a view crosses into an AppKit parent,
// or when SwiftUI requests an AppKit leaf. Its element owns its lifetime.
@MainActor final class Projection {
    let view: NSView
    let control: (any NativeObject)?
    let appKitParent: Bool
    private var constraints: [NSLayoutConstraint] = []
    private var dimensions: [CGFloat?] = []
    private var metal: MetalSurface.Driver?
    private var expanded: Bool?
    private var hadLabel = false

    init(_ element: Element, appKitParent: Bool) {
        self.appKitParent = appKitParent
        if case let .appKit(create, _) = element.recipe?.implementation {
            let object = create(NativeContext(element))
            control = object
            view = object.view
        } else if element.kind == .metal {
            let driver = MetalSurface.Driver()
            let surface = Canvas(frame: .zero, device: MTLCreateSystemDefaultDevice())
            surface.colorPixelFormat = .bgra8Unorm
            surface.framebufferOnly = false
            surface.delegate = driver
            view = surface
            control = nil
            metal = driver
        } else {
            let hosting = NSHostingView(rootView: NativeView(element: element))
            hosting.safeAreaRegions = []
            view = hosting
            control = nil
        }
        update(element)
        updateChildren(element)
    }

    func update(_ element: Element) {
        if let control, case let .appKit(_, apply) = element.recipe?.implementation { apply(control) }
        let p = element.props
        if let surface = view as? Canvas { metal?.update(surface, p, element) }
        // An NSViewRepresentable's outer frame is controlled by SwiftUI.
        guard appKitParent else { return }
        view.isHidden = p.hidden == true
        // The hosted SwiftUI subtree applies its own foreground and opacity.
        if control != nil || metal != nil { view.alphaValue = p.opacity ?? 1 }
        view.toolTip = p.help
        if let control = view as? NSControl { control.isEnabled = p.disabled != true }
        if p.accessible != nil || hadLabel {
            view.setAccessibilityLabel(p.accessible)
            hadLabel = p.accessible != nil
        }
        let grow = p.grow == true || p.fill == true
        if expanded != grow {
            expanded = grow
            for axis in [NSLayoutConstraint.Orientation.horizontal, .vertical] {
                view.setContentHuggingPriority(grow ? .init(100) : .init(251), for: axis)
            }
        }
        let values = [p.width,p.height,p.minWidth,p.minHeight,p.maxWidth,p.maxHeight]
        guard dimensions != values else { return }
        dimensions = values
        NSLayoutConstraint.deactivate(constraints)
        constraints = values.enumerated().compactMap { index, value in
            guard let value else { return nil }
            let axis = index.isMultiple(of: 2) ? view.widthAnchor : view.heightAnchor
            let constraint: NSLayoutConstraint
            switch index {
            case 0,1: constraint = axis.constraint(equalToConstant: value)
            case 2,3: constraint = axis.constraint(greaterThanOrEqualToConstant: value)
            default: constraint = axis.constraint(lessThanOrEqualToConstant: value)
            }
            constraint.priority = .init(index < 2 ? 990 : 999)
            return constraint
        }
        NSLayoutConstraint.activate(constraints)
    }

    func updateChildren(_ element: Element) {
        guard let control, element.recipe?.acceptsChildren == true else { return }
        control.setChildren(element.children.map { $0.project().view })
    }

    func dispose() {
        if let surface = view as? Canvas {
            surface.isPaused = true
            surface.input = nil
            surface.delegate = nil
        }
        control?.dismantle()
        NSLayoutConstraint.deactivate(constraints)
    }
}

extension Element {
    func project(appKitParent: Bool = true) -> Projection {
        if let projection { return projection }
        let result = Projection(self, appKitParent: appKitParent)
        projection = result
        return result
    }

    func dispose() {
        live = false
        projection?.dispose()
        projection = nil
        recipe = nil
    }
}

struct NativeIsland: NSViewRepresentable {
    let element: Element
    func makeNSView(context: Context) -> NSView { element.project(appKitParent: false).view }
    func updateNSView(_ view: NSView, context: Context) {
        // Tree.apply updates retained instances after the packet is validated.
    }
}
