import AppKit
import QuartzCore
@testable import ForeignViewsNative

struct Failure: Error, CustomStringConvertible { let description: String }
func check(_ pass: Bool, _ message: @autoclosure () -> String) throws {
    if !pass { throw Failure(description: message()) }
}
func footprint() throws -> Double {
    var vm = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: vm) / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &vm) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
    }
    try check(result == KERN_SUCCESS, "task_info failed")
    return Double(vm.phys_footprint) / 1_048_576
}

struct Trial: Encodable {
    var reuse = false
    var cells = 0, rows = 0, requests = 0
    var visibleCells = 0, partialRows = 0, scrollCallbacks = 0, axSelections = 0
    var firstLayoutMs = 0.0, footprintMiB = 0.0, afterScrollMiB = 0.0
    var stepsMs: [Double] = [], jumpsMs: [Double] = [], keysMs: [Double] = []
}

@MainActor enum Events {
    static var all: [(revision: Int, payload: Data)] = []
    static func selection(_ key: String, revision: Int = 1) throws {
        let data = all.last?.payload ?? Data()
        let body = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        try check(all.last?.revision == revision && body?["name"] as? String == "onSelect" &&
                  body?["value"] as? String == key, "Wrong event. Expected \(key) at revision \(revision)")
    }
}

@MainActor func run(_ prefix: String) throws -> Trial {
    let packets = try (0..<4).map { try Data(contentsOf: URL(fileURLWithPath: prefix + String($0) + ".bin")) }
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    let window = NSWindow(contentRect: NSRect(x: 12, y: 40, width: 800, height: 431),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.title = "Foreign Views  ·  Table benchmark"
    window.isReleasedWhenClosed = false
    let content = WindowContent(frame: window.contentView!.bounds)
    window.contentView = content
    let tree = Tree(registry: try NativeRegistry.installed()) { _, _, _, revision, bytes, size in
        MainActor.assumeIsolated {
            guard let bytes else { return }
            Events.all.append((Int(revision), Data(bytes: bytes, count: Int(size))))
        }
    }
    tree.content = content
    defer { tree.dispose(); window.close() }
    func apply(_ i: Int) throws { try packets[i].withUnsafeBytes { try tree.apply($0) } }
    func display() {
        content.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        CATransaction.flush()
    }
    var trial = Trial()
    window.orderBack(nil)
    display()
    let initial = try footprint()
    let start = CACurrentMediaTime()
    try apply(0)
    display()
    trial.firstLayoutMs = (CACurrentMediaTime() - start) * 1000
    trial.footprintMiB = try footprint() - initial
    guard let root = tree.root.children.first, let control = root.projection?.control as? TableControl,
          let state = root.recipe?.state as? TableControl.State else { throw Failure(description: "Missing table") }
    let table = control.table, scroll = control.scroll, records = state.records
    trial.reuse = state.options.reuse != false
    try check(window.makeFirstResponder(table) && table.numberOfRows == 145, "Missing input focus or wrong count")
    try check(control.key(table.selectedRow) == records.keys[0], "Wrong initial selection")

    // Check the original snapshot by key and every column. Never ask AppKit to
    // manufacture a missing cell in the assertion path.
    func validate(reversed: Bool = false, single: Bool = false) throws {
        try check(window.firstResponder === table, "Table lost focus")
        let rect = table.visibleRect, range = table.rows(in: rect)
        try check(range.length > 0 && rect.width > 0, "Table is empty")
        for row in range.location..<NSMaxRange(range) {
            let box = table.rect(ofRow: row)
            guard box.intersects(rect) else { continue }
            if rect.minY > box.minY || rect.maxY < box.maxY { trial.partialRows += 1 }
            guard let key = control.key(row), let record = records.lookup[key] else {
                throw Failure(description: "Missing record at \(row)")
            }
            let expectedRow = single ? 1 : (reversed ? records.keys.count - row - 1 : row)
            try check(record == expectedRow, "Wrong record for displayed row \(row)")
            for col in 0..<records.columnCount {
                let cell = table.view(atColumn: col, row: row, makeIfNecessary: false) as? NSTableCellView
                let expected = records.cells[record * records.columnCount + col]
                try check(cell?.textField?.stringValue == expected, "Missing or stale cell at \(row) / \(col), key \(key)")
                try check(cell?.textField?.accessibilityValue() as? String == expected, "Stale AX text at \(row) / \(col)")
                trial.visibleCells += 1
            }
        }
    }
    try validate()
    let prior = Events.all.count
    let distance = table.bounds.height - table.visibleRect.height
    try check(distance > 3000, "Insufficient scroll range")
    func scrollTo(_ y: CGFloat) throws -> Double {
        let t = CACurrentMediaTime()
        scroll.contentView.scroll(to: CGPoint(x: 0, y: y))
        scroll.reflectScrolledClipView(scroll.contentView)
        display()
        let ms = (CACurrentMediaTime() - t) * 1000
        try check(abs(table.visibleRect.minY - y) < 1.1, "Scroll did not reach \(y): \(table.visibleRect)")
        try validate()
        try check(control.key(table.selectedRow) == records.keys[0], "Scroll changed selection")
        return ms
    }
    for i in 0..<12 { _ = try autoreleasepool { try scrollTo(i % 2 == 0 ? distance : 0) } }
    for i in 1...120 {
        let ms = try autoreleasepool { try scrollTo((distance * CGFloat(i) / 120).rounded()) }
        trial.stepsMs.append(ms)
    }
    for i in 1...120 {
        let ms = try autoreleasepool { try scrollTo((distance * CGFloat((47 * i) % 120) / 120).rounded()) }
        trial.jumpsMs.append(ms)
    }
    trial.scrollCallbacks = Events.all.count - prior
    trial.afterScrollMiB = try footprint() - initial
    trial.rows = control.rowsMade
    trial.requests = control.cellRequests
    trial.cells = control.cellsMade

    for row in 1...100 {
        try autoreleasepool {
            guard let down = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function, .numericPad],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: "\u{F701}", charactersIgnoringModifiers: "\u{F701}", isARepeat: row > 1, keyCode: 125)
            else { throw Failure(description: "Cannot create arrow event") }
            let t = CACurrentMediaTime()
            table.keyDown(with: down)
            display()
            trial.keysMs.append((CACurrentMediaTime() - t) * 1000)
            try check(table.selectedRow == row && table.visibleRect.intersects(table.rect(ofRow: row)), "Hidden selection")
            try Events.selection(records.keys[row])
            try validate()
        }
    }

    // Exercise AppKit's public accessibility protocol without changing the
    // user's settings, requesting TCC access or injecting system input.
    func selectAX(_ row: Int, revision: Int = 1) throws {
        let accessible: NSView = table
        let axRows = accessible.accessibilityRows() ?? []
        try check(table.accessibilityRole() == .table && axRows.count == table.numberOfRows, "AX rows")
        guard axRows.indices.contains(row), let key = control.key(row) else { throw Failure(description: "Invalid AX target") }
        try check(!(accessible.accessibilityVisibleRows() ?? []).isEmpty, "Missing visible AX rows")
        let before = Events.all.count
        accessible.setAccessibilitySelectedRows([axRows[row]])
        display()
        let selected = accessible.accessibilitySelectedRows() ?? []
        try check(table.selectedRow == row && selected.count == 1, "AX selection failed")
        try check((selected[0] as? NSObject)?.isEqual(axRows[row]) == true, "Wrong row reported by AX")
        try check(Events.all.count == before + 1, "AX did not route exactly one selection")
        try Events.selection(key, revision: revision)
        try validate(reversed: revision == 2)
        trial.axSelections += 1
    }
    try selectAX(1)
    try apply(1)
    display()
    try check(table.numberOfRows == 1 && control.key(table.selectedRow) == "2", "Search dropped the selected key")
    try validate(single: true)
    try apply(2)
    display()
    try check(table.numberOfRows == 145 && table.selectedRow == 1, "Clearing search lost the selected key")
    try apply(3)
    display()
    try check(table.selectedRow == 143 && control.key(table.selectedRow) == "2", "Reorder selected the wrong record")
    try check(table.visibleRect.intersects(table.rect(ofRow: table.selectedRow)), "Visible selection scrolled offscreen after reorder")
    try validate(reversed: true)
    try selectAX(0, revision: 2)
    try check(control.key(table.selectedRow) == records.keys.last, "AX selected stale row")
    return trial
}

do {
    let trial = try run(CommandLine.arguments[1])
    print(String(decoding: try JSONEncoder().encode(trial), as: UTF8.self))
} catch {
    FileHandle.standardError.write(Data("Table benchmark failed: \(error)\n".utf8))
    exit(1)
}
