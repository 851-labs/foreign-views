import AppKit
import QuartzCore
@testable import ForeignViewsNative

private struct Trial: Encodable {
    var firstBytes = 0, totalBytes = 0, pages = 0, visible = 0
    var maxPages = 0, maxRows = 0, maxBytes = 0
    var startMiB = 0.0, peakMiB = 0.0
    var applyMs = 0.0, firstApplyMs = 0.0
}

private func footprint() throws -> Double {
    var vm = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: vm) / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &vm) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
    }
    guard result == KERN_SUCCESS else { throw WireError.invalid("task_info") }
    return Double(vm.phys_footprint) / 1_048_576
}

// The test driver exchanges exactly one real SDK packet per requested range.
// Pipe waits are deliberately outside the native apply and layout timer.
private func read(_ n: Int) throws -> Data {
    var data = Data()
    data.reserveCapacity(n)
    while data.count < n {
        guard let chunk = try FileHandle.standardInput.read(upToCount: n - data.count), !chunk.isEmpty else {
            throw WireError.invalid("truncated input")
        }
        data.append(chunk)
    }
    return data
}

@MainActor private func run(expected: Int, paged: Bool) throws -> Trial {
    NSApplication.shared.setActivationPolicy(.accessory)
    let window = NSWindow(contentRect: NSRect(x: 12, y: 20, width: 780, height: 441), styleMask: [.titled],
                          backing: .buffered, defer: false)
    window.title = "Foreign Views · Table data sources"
    window.isReleasedWhenClosed = false
    let content = WindowContent(frame: window.contentView!.bounds)
    window.contentView = content
    let tree = Tree(registry: try NativeRegistry.installed()) { _,_,_,_,_,_ in }
    tree.content = content
    defer { tree.dispose(); window.close() }
    func display() {
        content.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        CATransaction.flush()
    }
    window.orderBack(nil)
    display()
    var trial = Trial()
    trial.startMiB = try footprint()
    func sample() throws { trial.peakMiB = max(trial.peakMiB, try footprint() - trial.startMiB) }
    func receive() throws {
        let n = try read(4).withUnsafeBytes { Int(UInt32(littleEndian: $0.loadUnaligned(as: UInt32.self))) }
        guard n > 0, n <= 64 * 1024 * 1024 else { throw WireError.invalid("invalid packet size") }
        let data = try read(n)
        let start = CACurrentMediaTime()
        try data.withUnsafeBytes { try tree.apply($0) }
        display()
        trial.applyMs += (CACurrentMediaTime() - start) * 1_000
        trial.totalBytes += n
        try sample()
    }
    try receive()
    guard let element = tree.root.children.first, let control = element.projection?.control else {
        throw WireError.invalid("missing projection")
    }
    let full = control as? TableControl, page = control as? PagedTableControl
    guard paged == (page != nil), let table = full?.table ?? page?.table,
          table.numberOfRows == expected, window.makeFirstResponder(table) else {
        throw WireError.invalid("wrong control, extent or focus")
    }
    func settle() throws {
        guard let page else { return }
        page.refresh()
        var loads = 0
        while let requested = page.requested {
            loads += 1
            guard loads <= 4 else { throw WireError.invalid("excessive page requests") }
            FileHandle.standardOutput.write(Data("page \(requested)\n".utf8))
            try receive()
            trial.pages += 1
            page.refresh()
            trial.maxPages = max(trial.maxPages, page.pages.count)
            trial.maxRows = max(trial.maxRows, page.pages.values.reduce(0) { $0 + $1.keys.count })
            trial.maxBytes = max(trial.maxBytes, page.pages.values.reduce(0) { $0 + $1.bytes.count })
        }
    }
    for (i, row) in [0, 21, 99, 255, 256, 268, expected/2, expected - 1, 11, 7_010, expected - 2, 0].enumerated() {
        try autoreleasepool {
            table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
            table.scrollRowToVisible(row)
            display()
            try settle()
            if i == 0 {
                trial.firstBytes = trial.totalBytes
                trial.firstApplyMs = trial.applyMs
            }
            let visible = table.rows(in: table.visibleRect)
            guard visible.length > 0, NSLocationInRange(row, visible), table.selectedRow == row else {
                throw WireError.invalid("row is outside the viewport")
            }
            for index in visible.location..<NSMaxRange(visible) {
                guard (full?.key(index) ?? page?.key(index)) == String(index + 1),
                      let cell = table.view(atColumn: 3, row: index, makeIfNecessary: false) as? NSTableCellView,
                      let message = cell.textField?.stringValue, !message.isEmpty, message != "Loading…" else {
                    throw WireError.invalid("missing row \(index)")
                }
                trial.visible += 1
            }
            try sample()
        }
    }
    return trial
}

do {
    let result = try run(expected: Int(CommandLine.arguments[1])!, paged: CommandLine.arguments[2] == "paged")
    print(String(decoding: try JSONEncoder().encode(result), as: UTF8.self))
} catch {
    FileHandle.standardError.write(Data("Paging benchmark failed: \(error)\n".utf8))
    exit(1)
}
