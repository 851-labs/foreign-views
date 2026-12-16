import ForeignViewsModules

enum BookIndex {
    private static let books = ["Harbor lights", "Sea birds", "River harbor"]

    static func search(_ request: BookIndexQuery) async throws -> [BookIndexHit] {
        try await Task.sleep(for: .milliseconds(request.text == "cancel" ? 1500 : 10))
        return books.enumerated().compactMap { index, title in
            guard index >= request.start ?? 0, title.lowercased().contains(request.text) else { return nil }
            return BookIndexHit(page: index + 1, title: title)
        }
    }

    static func reset() async throws {}
    static func count() async throws -> Int { books.count }
    static func fail(_ text: String) async throws {
        throw NativeServiceFailure("badQuery", text)
    }
}
