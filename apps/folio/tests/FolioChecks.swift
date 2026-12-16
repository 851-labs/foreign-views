import AppKit
import ForeignViewsModules
import PDFKit

/// A test-only component linked into a copy of the app. Exercise only this
/// window's controls. Key equivalents are looked up directly in its own menu.
@MainActor final class FolioChecks: NativeComponent {
    typealias Options = FolioChecksOptions
    typealias Command = FolioChecksCommand
    let view = NSView()
    private let events: FolioChecksEvents
    private var task: Task<Void, Never>?

    init(context: NativeContext) { events = FolioChecksEvents(context: context) }
    func update(_ options: Options) {}
    func dismantle() { task?.cancel() }

    private func find<T: NSView>(_ type: T.Type, in parent: NSView) -> T? {
        if let result = parent as? T { return result }
        for child in parent.subviews {
            if let result = find(type, in: child) { return result }
        }
        return nil
    }

    private func shortcut(_ key: String, _ code: UInt16) -> Bool {
        guard let window = view.window,
              let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
                  timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                  context: nil, characters: key, charactersIgnoringModifiers: key, isARepeat: false, keyCode: code)
        else { return false }
        return NSApp.mainMenu?.performKeyEquivalent(with: event) == true
    }

    // PDFKit can change pages before the TypeScript onPosition handler has
    // committed the new menu. Never send a shortcut to a retiring menu.
    private func previousPageEnabled() -> Bool? {
        NSApp.mainMenu?.item(withTitle: "View")?.submenu?.item(withTitle: "Previous Page")?.isEnabled
    }

    private func wait(_ condition: () -> Bool) async -> Bool {
        for _ in 0..<180 {
            if Task.isCancelled { return false }
            if condition() { return true }
            try? await Task.sleep(for: .milliseconds(16))
        }
        return false
    }

    private func check() async -> String {
        guard let window = view.window, let parent = window.contentView,
              let field = find(NSSearchField.self, in: parent), let pdf = find(PDFView.self, in: parent),
              let doc = pdf.document, doc.pageCount == 6,
              doc.findString("CURRENT", withOptions: .caseInsensitive).count == 3
        else { return "document" }
        let initial = pdf.scaleFactor
        guard shortcut("=", 24), await wait({ pdf.scaleFactor > initial }) else { return "zoom in" }
        let enlarged = pdf.scaleFactor
        guard shortcut("-", 27), await wait({ pdf.scaleFactor < enlarged }) else { return "zoom out" }
        guard shortcut("0", 29), await wait({ pdf.autoScales }) else { return "fit page" }
        guard shortcut("f", 3), await wait({ field.currentEditor() != nil }) else { return "find focus" }
        field.stringValue = "current"
        field.delegate?.controlTextDidChange?(.init(name: NSControl.textDidChangeNotification, object: field))
        // Submit before the debounce has elapsed, then move to the second hit.
        guard field.sendAction(field.action, to: field.target),
              await wait({ pdf.currentPage === doc.page(at: 0) && pdf.highlightedSelections?.count == 1 })
        else { return "first match" }
        guard await wait({ previousPageEnabled() == false }) else { return "first page menu" }
        guard field.sendAction(field.action, to: field.target),
              await wait({ pdf.currentPage === doc.page(at: 3) && pdf.highlightedSelections?.count == 1 })
        else { return "second match" }
        guard await wait({ previousPageEnabled() == true }) else { return "second match menu" }
        guard shortcut("l", 37) else { return "reader shortcut" }
        guard await wait({ window.firstResponder === pdf }) else { return "reader focus" }
        guard let next = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
            characters: "\u{f703}", charactersIgnoringModifiers: "\u{f703}", isARepeat: false, keyCode: 124)
        else { return "key" }
        pdf.keyDown(with: next)
        guard await wait({ pdf.currentPage === doc.page(at: 4) && pdf.highlightedSelections?.count == 1 })
        else { return "page key" }
        return "verified"
    }

    func perform(_ command: Command) {
        task = Task { [weak self] in
            guard let self else { return }
            let result = await check()
            if !Task.isCancelled { events.onResult(result) }
        }
    }
}
