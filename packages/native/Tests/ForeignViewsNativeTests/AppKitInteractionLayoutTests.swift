import AppKit
import ForeignViewsModules
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor private func context() -> NativeContext {
    NativeContext(mounted: { true }) { message, _ in Issue.record("Unexpected event \(message)") }
}

@MainActor @Test func splitAppliesItsDividerAfterLayoutAndKeepsTheUsersPosition() throws {
    _ = NSApplication.shared
    let control = SplitControl(context: context())
    let split = try #require(control.view as? NSSplitView)
    let left = NSView(), right = NSView()
    let options = SplitControl.Options(vertical: nil, position: 175)
    control.update(options)
    control.setChildren([left])
    split.layoutSubtreeIfNeeded()
    control.setChildren([left, right])
    let rect = NSRect(x: 0, y: 0, width: 500, height: 260)
    let window = WindowPresentation.hiddenWindow(rect: rect, style: .titled)
    window.isReleasedWhenClosed = false
    window.contentView = split
    defer { window.close() }
    split.layoutSubtreeIfNeeded()
    #expect(split.isVertical && split.dividerStyle == .thin)
    #expect(split.holdingPriorityForSubview(at: 0) > split.holdingPriorityForSubview(at: 1))
    #expect(abs(left.frame.width - 175) < 1)
    // Reapplying unrelated props should not undo a user's divider drag.
    split.setPosition(205, ofDividerAt: 0)
    control.update(options)
    split.layoutSubtreeIfNeeded()
    #expect(abs(left.frame.width - 205) < 1)

    let next = NSView()
    control.setChildren([left, next])
    control.update(.init(vertical: false, position: 80))
    split.layoutSubtreeIfNeeded()
    #expect(right.superview == nil)
    #expect(split.arrangedSubviews == [left, next])
    #expect(!split.isVertical)
    #expect(abs(left.frame.height - 80) < 1)
}

@MainActor @Test func stackLaysOutSpacersAndSwitchesSeparatorAxes() throws {
    _ = NSApplication.shared
    let stack = StackControl(context: context())
    let spacer = SpacerControl(context: context())
    let divider = DividerControl(context: context())
    let options = try JSONDecoder().decode(StackControl.Options.self,
        from: Data(#"{"vertical":true,"background":3368601,"radius":8,"padding":6}"#.utf8))
    stack.update(try StackControl.prepare(options, data: nil, previous: nil))
    spacer.update(.init())
    divider.update(.init(vertical: false))
    stack.setChildren([spacer.view, divider.view])
    defer { stack.dismantle() }
    #expect(stack.stack.arrangedSubviews == [spacer.view, divider.view])
    #expect(stack.stack.layer?.cornerRadius == 8)
    let color = try #require(stack.stack.layer?.backgroundColor)
    #expect(color == NSColor(srgbRed: 0.2, green: 0.4, blue: 0.6, alpha: 1).cgColor)
    #expect(divider.view.layer?.backgroundColor != nil)
    let previous = try #require(divider.view.constraints.first { $0.firstAttribute == .height })
    #expect(previous.constant == 1 && previous.isActive)
    divider.update(.init(vertical: true))
    #expect(!previous.isActive)
    let current = try #require(divider.view.constraints.first { $0.firstAttribute == .width })
    #expect(current.constant == 1 && current.isActive)
    stack.setChildren([spacer.view])
    #expect(divider.view.superview == nil)
}

@MainActor @Test func appKitSymbolsAndButtonsClearStaleAssetsWhenUpdated() throws {
    _ = NSApplication.shared
    let symbol = SymbolControl(context: context())
    let image = try #require(symbol.view as? NSImageView)
    let label = LabelControl(context: context())
    let caption = try #require(label.view as? NSTextField)
    label.update(.init(text: "Mail", size: 14, weight: "bold", secondary: true, mono: false,
                       truncate: false, selectable: false, color: 0x336699, lines: 1))
    symbol.update(.init(icon: "envelope", size: 16, color: 0x336699))
    #expect(image.image != nil && image.symbolConfiguration != nil)
    #expect(image.contentTintColor == caption.textColor)
    #expect(caption.textColor == NSColor(srgbRed: 0.2, green: 0.4, blue: 0.6, alpha: 1))
    symbol.update(.init(icon: "foreign.views.missing", size: nil, color: nil))
    #expect(image.image == nil && image.contentTintColor == nil)
    let action = ButtonControl(context: context())
    let button = try #require(action.view as? NSButton)
    defer { action.dismantle() }
    func show(_ title: String, _ symbol: String?) {
        action.update(.init(title: title, symbol: symbol, shortcut: nil, prominent: false, borderless: true))
    }
    show("", "envelope")
    #expect(button.image != nil && button.imagePosition == .imageOnly)
    show("Mail", "envelope")
    #expect(button.imagePosition == .imageLeading && button.title == "Mail")
    show("Mail", nil)
    #expect(button.image == nil && button.imagePosition == .noImage)
}

#if DEBUG
@MainActor @Test func appKitErrorBannerReplacesAndDismissesWithoutLosingTheRoot() throws {
    _ = NSApplication.shared
    let content = WindowContent(frame: NSRect(x: 0, y: 0, width: 400, height: 240))
    let child = NSView()
    content.install(child)
    func banner() throws -> NSStackView {
        try #require(content.subviews.compactMap { $0 as? NSStackView }.first)
    }
    content.report("Unclosed tag")
    let first = try banner()
    content.report("Unexpected token")
    #expect(first.superview == nil && content.subviews.count == 2)
    let current = try banner()
    let message = try #require(current.arrangedSubviews.first as? NSTextField)
    let button = try #require(current.arrangedSubviews.last as? NSButton)
    #expect(message.stringValue == "Unexpected token")
    #expect(message.isSelectable && message.maximumNumberOfLines == 6)
    #expect(button.sendAction(button.action, to: button.target))
    #expect(content.subviews == [child])
    content.report("Invalid command")
    content.report("")
    #expect(content.subviews == [child])
}
#endif

@MainActor @Test func disposedControllerIslandMountsAnEmptyHostWithoutRecreatingItsProjection() throws {
    _ = NSApplication.shared
    let element = Element(id: 1, kind: .native) { _,_,_,_,_,_ in Issue.record("Disposed island sent an event") }
    // A scroll viewport can request its first view after the element has left the tree.
    element.dispose()
    let hosting = NSHostingView(rootView: ControllerIsland(element: element))
    let window = WindowPresentation.hiddenWindow(rect: NSRect(x: 0, y: 0, width: 320, height: 130), style: .titled)
    window.isReleasedWhenClosed = false
    window.contentView = hosting
    defer { window.close() }
    hosting.layoutSubtreeIfNeeded()
    _ = hosting.fittingSize
    hosting.layoutSubtreeIfNeeded()
    func findHost(_ view: NSView) -> WindowContent? {
        if let host = view as? WindowContent { return host }
        for child in view.subviews {
            if let host = findHost(child) { return host }
        }
        return nil
    }
    let placeholder = try #require(findHost(hosting))
    #expect(placeholder.subviews.isEmpty && placeholder.owner?.view === placeholder)
    #expect(element.projection == nil)
}
