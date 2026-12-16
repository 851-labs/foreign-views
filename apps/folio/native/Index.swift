import ForeignViewsModules
import ImageIO
import PDFKit
import UniformTypeIdentifiers

/// Only opaque identities, page numbers, match counts and small JPEGs cross
/// into TypeScript. Neither the document bytes nor the open URL leave Swift.
enum FolioIndex {
    @MainActor private static var library: [String: PageIndex] = [:]

    @MainActor static func register(_ data: Data) -> String {
        let id = UUID().uuidString
        library[id] = PageIndex(data)
        return id
    }

    @MainActor static func remove(_ id: String) { library[id] = nil }

    private static func index(_ key: String) async throws -> PageIndex {
        guard let book = await library[key] else { throw NativeServiceFailure("closed", "This document has closed.") }
        return book
    }

    static func search(_ query: FolioIndexQuery) async throws -> [FolioIndexMatch] {
        try await index(query.book).search(query.text)
    }

    static func thumbnails(_ request: FolioIndexRange) async throws -> [FolioIndexPage] {
        try await index(request.book).thumbnails(request.indices)
    }
}

/// Use the same UTF-16 ranges for counts on the index actor and highlights
/// on the visible PDF page. Bound very common terms in large imported files.
func matches(_ term: String, in page: PDFPage) -> [NSRange] {
    guard !term.isEmpty, let text = page.string as NSString? else { return [] }
    var result: [NSRange] = []
    var position = 0
    while position < text.length && result.count < 256 {
        let range = text.range(of: term, options: [.caseInsensitive, .diacriticInsensitive],
                               range: NSRange(location: position, length: text.length-position))
        if range.location == NSNotFound || range.length == 0 { break }
        result.append(range)
        position = NSMaxRange(range)
    }
    return result
}

private actor PageIndex {
    // The index and the visible PDFView never mutate the same PDFDocument.
    private let data: Data
    private lazy var pdf = PDFDocument(data: data)
    init(_ data: Data) { self.data = data }

    func search(_ term: String) throws -> [FolioIndexMatch] {
        guard !term.isEmpty, term.utf8.count <= 512, let pdf else {
            throw NativeServiceFailure("query", "Use a shorter search term.")
        }
        var results: [FolioIndexMatch] = []
        for i in 0..<pdf.pageCount {
            try Task.checkCancellation()
            guard let page = pdf.page(at: i) else { continue }
            let count = matches(term, in: page).count
            if count > 0 { results.append(FolioIndexMatch(index: i, occurrences: count)) }
        }
        return results
    }

    func thumbnails(_ indices: [Int]) throws -> [FolioIndexPage] {
        guard indices.count <= 6, let pdf else { throw NativeServiceFailure("range", "Choose up to six pages.") }
        return try indices.map { i in
            try Task.checkCancellation()
            guard (0..<pdf.pageCount).contains(i), let page = pdf.page(at: i)?.pageRef,
                  let bitmap = CGContext(data: nil, width: 148, height: 108, bitsPerComponent: 8, bytesPerRow: 0,
                                         space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
            else { throw NativeServiceFailure("page", "Preview unavailable.") }

            let rect = CGRect(x: 0, y: 0, width: bitmap.width, height: bitmap.height)
            bitmap.setFillColor(gray: 1, alpha: 1)
            bitmap.fill(rect)
            bitmap.concatenate(page.getDrawingTransform(.cropBox, rect: rect, rotate: 0, preserveAspectRatio: true))
            bitmap.drawPDFPage(page)
            let result = NSMutableData()
            guard let image = bitmap.makeImage(),
                  let sink = CGImageDestinationCreateWithData(result, UTType.jpeg.identifier as CFString, 1, nil)
            else { throw NativeServiceFailure("image", "Could not create a preview.") }
            CGImageDestinationAddImage(sink, image, [kCGImageDestinationLossyCompressionQuality: 0.84] as CFDictionary)
            guard CGImageDestinationFinalize(sink) else { throw NativeServiceFailure("image", "Could not finish a preview.") }
            return FolioIndexPage(index: i, preview: (result as Data).base64EncodedString())
        }
    }
}
