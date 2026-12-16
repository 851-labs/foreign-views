#if !FV_OMIT_APPKIT_TABLE || !FV_OMIT_APPKIT_PAGED_TABLE
import Foundation

// Copy-on-write at page granularity. Preflighting one edited cell duplicates
// only the outer references and a small page. Old recipes remain immutable
// if another command later in the packet is invalid.
struct TableStrings {
    private static let capacity = 256
    private var pages: [[String]] = []
    private(set) var count = 0

    mutating func append(_ value: String) {
        if count.isMultiple(of: Self.capacity) {
            var page: [String] = []
            page.reserveCapacity(Self.capacity)
            pages.append(page)
        }
        pages[count / Self.capacity].append(value)
        count += 1
    }

    subscript(_ i: Int) -> String {
        get { pages[i / Self.capacity][i % Self.capacity] }
        set { pages[i / Self.capacity][i % Self.capacity] = newValue }
    }
}

/// A snapshot or a new immutable revision based on a previous snapshot.
/// Row IDs and lookup are shared through Swift's copy-on-write collections.
final class TableRecords {
    let bytes: Data
    let columnCount: Int
    private(set) var keys: [String] = []
    private(set) var cells = TableStrings()
    private(set) var lookup: [String: Int] = [:]
    private(set) var search = TableStrings()
    private(set) var size = 8
    private(set) var baseRevision: Int?
    private(set) var edited = IndexSet()

    init(_ bytes: Data, columns: Int, previous: TableRecords? = nil, revision: Int? = nil, searchable: Bool = true) throws {
        self.bytes = bytes
        columnCount = columns
        try bytes.withUnsafeBytes { data in
            var reader = Reader(data: data)
            let flag = try reader.u32()
            let count = Int(flag & 0x7fff_ffff)
            let patch = flag & 0x8000_0000 != 0
            guard try reader.u32() == columns, count <= 1_000_000,
                  count <= reader.remaining / (4 * (columns + 1)) else { throw WireError.invalid("table extent") }
            if patch {
                guard let previous, let revision, previous.columnCount == columns, count > 0,
                      count <= previous.keys.count, try reader.double() == Double(revision) else {
                    throw WireError.invalid("stale table edit or missing base")
                }
                baseRevision = revision
                size = previous.size
                keys = previous.keys
                lookup = previous.lookup
                cells = previous.cells
                search = previous.search
            } else {
                keys.reserveCapacity(count)
                lookup.reserveCapacity(count)
                size = bytes.count
            }

            var touched = Set<Int>()
            if patch { touched.reserveCapacity(count) }
            var values: [String] = []
            values.reserveCapacity(columns)
            for row in 0..<count {
                let id = try reader.string()
                values.removeAll(keepingCapacity: true)
                for _ in 0..<columns { values.append(try reader.string()) }
                let text = searchable ? values.joined(separator: " ").lowercased() : ""
                if patch {
                    guard let index = lookup[id], touched.insert(index).inserted else {
                        throw WireError.invalid("unknown or repeated table edit")
                    }
                    for (col, value) in values.enumerated() {
                        let i = index * columns + col
                        size += value.utf8.count - cells[i].utf8.count
                        cells[i] = value
                    }
                    search[index] = text
                } else {
                    guard !id.isEmpty, lookup.updateValue(row, forKey: id) == nil else {
                        throw WireError.invalid("missing or duplicate record ID")
                    }
                    keys.append(id)
                    for value in values { cells.append(value) }
                    if searchable { search.append(text) }
                }
            }
            if patch { edited = IndexSet(touched.sorted()) }
            guard reader.remaining == 0, size <= 60 * 1024 * 1024 else { throw WireError.invalid("invalid table size") }
        }
    }
}
#endif
