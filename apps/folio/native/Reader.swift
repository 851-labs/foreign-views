import AppKit
import ForeignViewsModules
import PDFKit
import UniformTypeIdentifiers

private let maxBytes = 48 * 1024 * 1024

@MainActor final class Reader: NativeControllerComponent {
    typealias Options = ReaderOptions
    typealias Command = ReaderCommand
    private let panel: DocumentController
    var controller: NSViewController { panel }

    init(context: NativeContext) { panel = DocumentController(events: ReaderEvents(context: context)) }
    func update(_ options: Options) { panel.highlight(options.highlight ?? "") }
    func perform(_ command: Command) { panel.perform(command) }
    func dismantle() { panel.stop() }
}

private final class PageView: PDFView {
    // Keep navigation local to the open document.
    override func perform(_ action: PDFAction) {
        if action is PDFActionGoTo { super.perform(action) }
    }
    override func keyDown(with event: NSEvent) {
        guard event.modifierFlags.intersection([.command, .option, .control, .shift]).isEmpty else {
            super.keyDown(with: event)
            return
        }
        switch event.keyCode {
        case 123, 116: goToPreviousPage(nil)
        case 124, 121: goToNextPage(nil)
        default: super.keyDown(with: event)
        }
    }
}

private final class DocumentController: NSViewController {
    private let pdf = PageView()
    private let events: ReaderEvents
    private var loading: Task<Void, Never>?
    private var document: ReaderBook?
    private var source: Data?
    private var query = ""
    private var lastPosition: ReaderPosition?
    private var sheet: NSSavePanel?

    init(events: ReaderEvents) {
        self.events = events
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { nil }

    override func loadView() {
        pdf.displayMode = .singlePage
        pdf.backgroundColor = NSColor(srgbRed: 0.905, green: 0.916, blue: 0.921, alpha: 1)
        pdf.pageBreakMargins = NSEdgeInsets(top: 10, left: 10, bottom: 10, right: 10)
        pdf.autoScales = true
        view = pdf
        for name: Notification.Name in [.PDFViewPageChanged, .PDFViewScaleChanged] {
            NotificationCenter.default.addObserver(self, selector: #selector(changed), name: name, object: pdf)
        }
    }

    // Start loading the bundled document as soon as PDFView is ready.
    override func viewDidLoad() {
        super.viewDidLoad()
        if document == nil && loading == nil { load(nil) }
    }

    func stop() {
        NotificationCenter.default.removeObserver(self)
        loading?.cancel()
        sheet?.cancel(nil)
        sheet = nil
        if let document { FolioIndex.remove(document.id) }
        document = nil
        pdf.document = nil
        source = nil
    }

    @concurrent private static func read(_ file: URL?) async throws -> Data {
        if let file {
            let handle = try FileHandle(forReadingFrom: file)
            defer { try? handle.close() }
            guard let data = try handle.read(upToCount: maxBytes+1), data.count <= maxBytes else {
                throw NativeServiceFailure("size", "Choose a PDF up to 48 MiB.")
            }
            return data
        }
        guard let sample = Atlas.data else { throw NativeServiceFailure("sample", "Could not draw the guide.") }
        return sample
    }

    private func load(_ file: URL?) {
        loading?.cancel()
        loading = Task { [weak self] in
            defer { if !Task.isCancelled { self?.loading = nil } }
            do {
                let data = try await Self.read(file)
                guard !Task.isCancelled, let self else { return }
                guard let book = PDFDocument(data: data), !book.isLocked, (1...512).contains(book.pageCount) else {
                    events.onError("Choose an unlocked PDF with 1–512 pages.")
                    return
                }
                if let document { FolioIndex.remove(document.id) }
                document = nil
                source = data
                lastPosition = nil
                query = ""
                pdf.highlightedSelections = nil
                pdf.document = book
                pdf.autoScales = true
                let info = ReaderBook(id: FolioIndex.register(data), sample: file == nil,
                                      title: file?.lastPathComponent ?? "Drift · Ocean Studies.pdf",
                                      titles: file == nil ? Atlas.titles : (1...book.pageCount).map { "Page " + String($0) })
                document = info
                events.onBook(info)
                changed()
            } catch {
                if !Task.isCancelled {
                    self?.events.onError((error as? NativeServiceFailure)?.message ?? "Could not read the selected PDF.")
                }
            }
        }
    }

    func highlight(_ term: String) {
        guard term != query else { return }
        query = term
        refreshHighlights()
    }

    private func refreshHighlights() {
        guard let page = pdf.currentPage, !query.isEmpty, query.utf8.count <= 512 else {
            pdf.highlightedSelections = nil
            return
        }
        pdf.highlightedSelections = matches(query, in: page).compactMap { range in
            guard NSMaxRange(range) <= page.numberOfCharacters else { return nil }
            let selection = page.selection(for: range)
            selection?.color = NSColor.systemYellow.withAlphaComponent(0.65)
            return selection
        }
    }

    @objc private func changed() {
        guard let document, let book = pdf.document, let page = pdf.currentPage else { return }
        let index = book.index(for: page)
        guard document.titles.indices.contains(index) else { return }
        let scale = pdf.scaleFactor
        guard scale.isFinite else { return }
        let value = ReaderPosition(book: document.id, fit: pdf.autoScales, index: index,
                                   scale: Int((min(1000,max(0,scale))*100).rounded()))
        if value == lastPosition { return }
        if lastPosition?.index != index { refreshHighlights() }
        lastPosition = value
        events.onPosition(value)
    }

    func perform(_ command: ReaderCommand) {
        switch command {
        case let .show(target):
            if let document, target.book == document.id, document.titles.indices.contains(target.index),
               let page = pdf.document?.page(at: target.index) { pdf.go(to: page) }
        case .fit: pdf.autoScales = true
        case .zoomIn: pdf.autoScales = false; pdf.zoomIn(nil)
        case .zoomOut: pdf.autoScales = false; pdf.zoomOut(nil)
        case .focus: view.window?.makeFirstResponder(pdf)
        case .sample: load(nil)
        case .open: choose()
        case .saveCopy: save()
        }
        changed()
    }

    private func choose() {
        guard sheet == nil, let window = view.window else { return }
        let dialog = NSOpenPanel()
        sheet = dialog
        dialog.allowedContentTypes = [.pdf]
        dialog.canChooseDirectories = false
        dialog.allowsMultipleSelection = false
        dialog.beginSheetModal(for: window) { [weak self, weak dialog] response in
            guard let self, self.sheet === dialog else { return }
            self.sheet = nil
            if response == .OK, let url = dialog?.url { self.load(url) }
        }
    }

    @concurrent private static func write(_ data: Data, to url: URL) async throws {
        try data.write(to: url, options: .atomic)
    }

    private func save() {
        guard sheet == nil, let window = view.window, let source, let document else { return }
        let dialog = NSSavePanel()
        sheet = dialog
        dialog.allowedContentTypes = [.pdf]
        dialog.nameFieldStringValue = document.sample ? "Drift.pdf" : "Copy of " + document.title
        dialog.beginSheetModal(for: window) { [weak self, weak dialog] response in
            guard let self, self.sheet === dialog else { return }
            self.sheet = nil
            guard response == .OK, let url = dialog?.url else { return }
            // A confirmed save should finish even if the reader changes pages.
            Task { [weak self] in
                do {
                    try await Self.write(source, to: url)
                    if self?.document?.id == document.id { self?.events.onSave() }
                } catch {
                    self?.events.onError("Could not save a copy.")
                }
            }
        }
    }
}
