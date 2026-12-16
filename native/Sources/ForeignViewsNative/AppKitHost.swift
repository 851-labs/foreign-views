import ForeignViewsModules
import AppKit
import MetalKit
import SwiftUI

/// AppKit owns the content view in imperative windows. No SwiftUI hierarchy is
/// created unless a SwiftUI child is actually mounted.
@MainActor final class WindowContent: NSView {
    private weak var current: NSView?
    private(set) weak var owner: NSViewController?

    func makeController() -> NSViewController {
        let result = NSViewController()
        result.view = self
        owner = result
        return result
    }

    #if DEBUG
    private var banner: NSView?
    @objc private func dismiss() { banner?.removeFromSuperview(); banner = nil }
    func report(_ message: String) {
        dismiss()
        if message.isEmpty { return }
        let label = NSTextField(wrappingLabelWithString: message)
        label.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
        label.maximumNumberOfLines = 6
        label.textColor = .white
        label.isSelectable = true
        label.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        let close = NSButton(title: "Dismiss", target: self, action: #selector(dismiss))
        let stack = NSStackView(views: [label, close])
        stack.edgeInsets = NSEdgeInsets(top: 10, left: 12, bottom: 10, right: 12)
        stack.wantsLayer = true
        stack.layer?.cornerRadius = 12
        stack.layer?.backgroundColor = NSColor.black.withAlphaComponent(0.93).cgColor
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        NSLayoutConstraint.activate([
            stack.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -12),
            stack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 12),
            stack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -12)
        ])
        banner = stack
    }
    #endif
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
    #if !FV_OMIT_NAVIGATION
    private(set) var navigation: WindowNavigation?
    #endif
    private var metal: MetalSurface.Driver?
    private var expanded: Bool?
    private var hadLabel = false
    private var hadVisibility = false

    // SwiftUI provides the lifetime of an island. The window provides it for
    // direct AppKit roots. Stacks inherit a weak owner, including later inserts.
    private(set) var island: NSViewController?
    private weak var owner: NSViewController?
    private var childController: NSViewController?

    init(_ element: Element, appKitParent: Bool, owner: NSViewController?) {
        self.appKitParent = appKitParent
        self.owner = owner
        #if !FV_OMIT_NAVIGATION
        if element.kind == .splitView {
            let controller = WindowNavigation()
            navigation = controller
            control = nil
            view = controller.view
            if appKitParent {
                owner?.addChild(controller)
                childController = controller
            } else { island = controller }
            controller.update(element)
            update(element)
            return
        }
        #endif
        if case let .appKit(create, _) = element.recipe?.implementation {
            let object = create(NativeContext(element))
            control = object
            if let component = object as? any NativeControllerComponent {
                let controller = component.controller
                if !appKitParent {
                    let root = WindowContent()
                    island = root.makeController()
                    self.owner = island
                }
                childController = controller
                self.owner?.addChild(controller)
                view = controller.view
            } else {
                view = object.view
                if !appKitParent && element.recipe?.acceptsChildren == true {
                    let container = NSViewController()
                    container.view = view
                    island = container
                    self.owner = container
                }
            }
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
        if let host = island?.view as? WindowContent { host.install(view) }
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
        if p.accessibilityHidden != nil || hadVisibility {
            view.setAccessibilityHidden(p.accessibilityHidden == true)
            hadVisibility = p.accessibilityHidden != nil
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
        control.setChildren(element.children.map { $0.project(owner: owner).view })
    }

    func dispose() {
        #if !FV_OMIT_NAVIGATION
        navigation?.dismantle()
        navigation = nil
        #endif
        if let surface = view as? Canvas {
            surface.isPaused = true
            surface.input = nil
            surface.delegate = nil
        }
        if let childController {
            childController.view.removeFromSuperview()
            childController.removeFromParent()
            self.childController = nil
        }
        control?.dismantle()
        NSLayoutConstraint.deactivate(constraints)
    }
}

extension Element {
    func project(appKitParent: Bool = true, owner: NSViewController? = nil) -> Projection {
        if let projection { return projection }
        let result = Projection(self, appKitParent: appKitParent, owner: owner)
        projection = result
        if let pending = pendingCommands, let control = result.control {
            pendingCommands = nil
            for operation in pending { operation(control) }
        }
        return result
    }

    func dispose() {
        live = false
        pendingCommands = nil
        projection?.dispose()
        projection = nil
        recipe = nil
    }
}

/// Even a stack created empty needs a parent for future controller inserts.
/// SwiftUI controls the outer frame and the tree owns each retained component.
struct ControllerIsland: NSViewControllerRepresentable {
    let element: Element
    func makeNSViewController(context: Context) -> NSViewController {
        if element.live, let owner = element.project(appKitParent: false).island { return owner }
        return WindowContent().makeController()
    }
    func updateNSViewController(_ controller: NSViewController, context: Context) {}
}

struct NativeIsland: NSViewRepresentable {
    let element: Element
    func makeNSView(context: Context) -> NSView { element.project(appKitParent: false).view }
    func updateNSView(_ view: NSView, context: Context) {
        // Tree.apply updates retained instances after the packet is validated.
    }
}
