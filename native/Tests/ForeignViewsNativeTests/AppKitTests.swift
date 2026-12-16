import ForeignViewsModules
import AppKit
import Testing
@testable import ForeignViewsNative

private func packed(_ records: [[String]], columns: Int = 2) -> Data {
    var data = Data()
    func word(_ size: Int) { withUnsafeBytes(of: UInt32(size).littleEndian) { data.append(contentsOf: $0) } }
    word(records.count)
    word(columns)
    for record in records {
        for text in record {
            word(text.utf8.count)
            data.append(contentsOf: text.utf8)
        }
    }
    return data
}

private let spec = #"[{"title":"Level","width":90},{"title":"Message","width":210,"mono":true}]"#
private let sample = [["alpha","Note","Hello"],["beta","Fault","Łódź 👋"],["gamma","Note","Morning"]]
private let encoded = packed(sample)
@MainActor private var events: [(String, Int, String)] = []
@MainActor private func target() -> Element {
    Element(id: 1, kind: .native) { _, _, _, revision, ptr, count in
        MainActor.assumeIsolated {
            guard let ptr,
                  let object = try? JSONSerialization.jsonObject(with: Data(bytes: ptr, count: Int(count))) as? [String: Any],
                  let name = object["name"] as? String else { return }
            events.append((name, Int(revision), String(describing: object["value"] ?? "")))
        }
    }
}

@MainActor @Test func tableChecksBoundsAndSnapshotRevisions() throws {
    let options = TableControl.Options(columnSpec: spec, revision: 1)
    let state = try TableControl.prepare(options, data: encoded, previous: nil)
    #expect(state.records.cells[3] == "Łódź 👋")
    let invalid = [Data(), Data(encoded.dropLast()), encoded + [0], packed(sample + [sample[0]]),
                   packed([["","a","b"]]), packed(sample, columns: 3)]
    for data in invalid {
        #expect(throws: (any Error).self) { try TableControl.prepare(options, data: data, previous: nil) }
    }
    let changed = packed(sample.reversed())
    #expect(throws: (any Error).self) { try TableControl.prepare(options, data: changed, previous: state) }
    let valid = try TableControl.prepare(.init(columnSpec: spec, revision: 2), data: changed, previous: state)
    #expect(throws: (any Error).self) { try TableControl.prepare(options, data: changed, previous: valid) }
    var bad = options
    bad.filterColumn = 2
    #expect(throws: (any Error).self) { try TableControl.prepare(bad, data: encoded, previous: state) }
}

@MainActor @Test func tableUsesRealKeyboardAndPreservesAKeyAcrossReorders() throws {
    _ = NSApplication.shared
    events = []
    let model = target()
    let control = TableControl(context: NativeContext(model))
    let table = control.table
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 420, height: 230),
                          styleMask: [.titled, .resizable], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = control.view
    defer { control.dismantle(); window.close() }
    let first = try TableControl.prepare(.init(columnSpec: spec, revision: 1, selection: "alpha"), data: encoded, previous: nil)
    control.update(first)
    control.view.layoutSubtreeIfNeeded()
    #expect(table.numberOfRows == 3)
    #expect(control.key(table.selectedRow) == "alpha")
    #expect(events.map(\.0) == ["onCount"])
    #expect(window.makeFirstResponder(table))
    let arrow = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function,.numericPad],
        timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "\u{F701}",
        charactersIgnoringModifiers: "\u{F701}", isARepeat: false, keyCode: 125))
    table.keyDown(with: arrow)
    #expect(control.key(table.selectedRow) == "beta")
    #expect(events.last?.0 == "onSelect")
    #expect(events.last?.1 == 1)
    #expect(events.last?.2 == "beta")
    let reversed = packed([sample[1],sample[2],sample[0]])
    let second = try TableControl.prepare(.init(columnSpec: spec, revision: 2, selection: "alpha"), data: reversed, previous: first)
    control.update(second)
    #expect(control.key(table.selectedRow) == "beta")
    #expect(table.selectedRow == 0)
    var options = second.options
    options.query = "ŁÓdź"
    let searched = try TableControl.prepare(options, data: reversed, previous: second)
    #expect(second.records === searched.records)
    control.update(searched)
    #expect(table.numberOfRows == 1)
    #expect(control.key(table.selectedRow) == "beta")
    options.filterValue = "Note"
    control.update(try TableControl.prepare(options, data: reversed, previous: searched))
    #expect(table.numberOfRows == 0)
    #expect(table.selectedRow == -1)
    #expect(events.filter { $0.0 == "onSelect" }.count == 1)
    #expect(events.last?.2 == "0")
    #expect(window.firstResponder === table)
    control.dismantle()
    #expect(table.target == nil && table.delegate == nil && table.dataSource == nil)
    #expect(control.key(0) == nil)
}

@MainActor @Test func tableReordersKeepVisibleSelectionAndRespectManualScrolling() throws {
    _ = NSApplication.shared
    let model = Element(id: 1, kind: .native) { _,_,_,_,_,_ in }
    let control = TableControl(context: NativeContext(model))
    let table = control.table
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 344, height: 186),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = control.view
    defer { control.dismantle(); window.close() }
    let data = (0..<100).map { ["key\($0)", "Info", "Record \($0)"] }
    var state: TableControl.State?
    func apply(_ records: [[String]]) throws {
        let options = TableControl.Options(columnSpec: spec, revision: (state?.options.revision ?? 0) + 1, selection: "key1")
        let next = try TableControl.prepare(options, data: packed(records), previous: state)
        control.update(next)
        state = next
        control.view.layoutSubtreeIfNeeded()
    }
    try apply(data)
    #expect(window.makeFirstResponder(table))
    // AppKit can return lightweight row proxies. Keep them opaque, like
    // an accessibility client, instead of downcasting each to a row view.
    let accessible: NSView = table
    let rows = try #require(accessible.accessibilityRows())
    #expect(rows.count == 100)
    accessible.setAccessibilitySelectedRows([rows[2]])
    #expect(control.key(table.selectedRow) == "key2")
    try apply(data.reversed())
    #expect(table.selectedRow == 97)
    #expect(table.visibleRect.intersects(table.rect(ofRow: 97)))
    #expect(control.key(table.selectedRow) == "key2")
    #expect(accessible.accessibilitySelectedRows()?.count == 1)
    table.scrollRowToVisible(51)
    control.view.layoutSubtreeIfNeeded()
    #expect(!table.visibleRect.intersects(table.rect(ofRow: 97)))
    try apply(data)
    #expect(table.selectedRow == 2)
    #expect(table.visibleRect.intersects(table.rect(ofRow: 51)))
    #expect(!table.visibleRect.intersects(table.rect(ofRow: 2)))
    #expect(window.firstResponder === table)
}

@MainActor @Test func nativeContainerFillsBoundsAndReordersChildrenInPlace() throws {
    _ = NSApplication.shared
    let model = target()
    let context = NativeContext(model)
    let stack = StackControl(context: context)
    let root = WindowContent(frame: NSRect(x: 0, y: 0, width: 360, height: 120))
    let a = NSView(), b = NSView()
    a.heightAnchor.constraint(equalToConstant: 25).isActive = true
    let options = try JSONDecoder().decode(StackControl.Options.self, from: Data(#"{"vertical":true,"padding":10,"spacing":8}"#.utf8))
    stack.update(options)
    stack.setChildren([a, b])
    root.install(stack.view)
    root.layoutSubtreeIfNeeded()
    #expect(a.frame.width == 340)
    #expect(b.frame.height == 67)
    stack.setChildren([b, a])
    root.layoutSubtreeIfNeeded()
    #expect(stack.stack.arrangedSubviews == [b, a])
    stack.setChildren([b])
    root.layoutSubtreeIfNeeded()
    #expect(a.superview == nil)
    #expect(b.frame.height == 100)
    stack.dismantle()
    root.install(nil)
    #expect(root.subviews.isEmpty)
}

private func edits(_ rows: [[String]], against base: Double = 1) -> Data {
    var value = packed(rows)
    value[3] |= 128
    withUnsafeBytes(of: base.bitPattern.littleEndian) { value.insert(contentsOf: $0, at: 8) }
    return value
}

@MainActor @Test func tableEditsAreTransactionalAndCanWaitForAnOffscreenProjection() throws {
    let first = try TableControl.prepare(.init(columnSpec: spec, revision: 1), data: encoded, previous: nil)
    let options = TableControl.Options(columnSpec: spec, revision: 2)
    let change = ["beta","Fault","東京"]
    let patch = edits([change])
    for invalid in [edits([]), edits([change,change]), edits([change,["absent","a","b"]]),
                    edits([change], against: 2), edits([change], against: .nan), patch + [0], Data(patch.dropLast())] {
        #expect(throws: WireError.self) { try TableControl.prepare(options, data: invalid, previous: first) }
    }
    #expect(throws: WireError.self) { try TableControl.prepare(options, data: patch, previous: nil) }
    let second = try TableControl.prepare(options, data: patch, previous: first)
    #expect(first.records.cells[3] == "Łódź 👋")
    #expect(second.records.cells[3] == "東京")
    #expect(second.records.size == packed([sample[0],change,sample[2]]).count)
    #expect(second.records.edited == IndexSet(integer: 1))
    let retry = try TableControl.prepare(options, data: patch, previous: second)
    #expect(retry.records === second.records)
    let later = TableControl.Options(columnSpec: spec, revision: 3)
    #expect(throws: WireError.self) { try TableControl.prepare(later, data: patch, previous: second) }
    let third = try TableControl.prepare(later, data: edits([["gamma","Note","Night"]], against: 2), previous: second)
    #expect(third.records.cells[3] == "東京")
    #expect(third.records.cells[5] == "Night")
    #expect(second.records.cells[5] == "Morning")
    _ = NSApplication.shared
    let model = Element(id: 1, kind: .native) { _,_,_,_,_,_ in }
    let control = TableControl(context: NativeContext(model))
    defer { control.dismantle() }
    control.update(third)
    #expect(control.table.numberOfRows == 3)
    let view = control.table.view(atColumn: 1, row: 1, makeIfNecessary: true) as? NSTableCellView
    #expect(view?.textField?.stringValue == "東京")
}

@MainActor @Test func tableEditsUpdateSearchAndPreserveUnchangedViews() throws {
    _ = NSApplication.shared
    let model = Element(id: 1, kind: .native) { _,_,_,_,_,_ in }
    let control = TableControl(context: NativeContext(model)), window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 400, height: 240), styleMask: [.titled], backing: .buffered, defer: false)
    let table = control.table
    window.isReleasedWhenClosed = false
    window.contentView = control.view
    defer { control.dismantle(); window.close() }
    var state = try TableControl.prepare(.init(columnSpec: spec, revision: 1, selection: "gamma", query: "note"),
                                         data: encoded, previous: nil)
    control.update(state)
    control.view.layoutSubtreeIfNeeded()
    #expect(table.numberOfRows == 2)
    #expect(window.makeFirstResponder(table))
    let stable = try #require(table.view(atColumn: 1, row: 1, makeIfNecessary: true))
    func apply(_ rows: [[String]]) throws {
        let base = state.options.revision
        state = try TableControl.prepare(.init(columnSpec: spec, revision: base + 1, selection: "gamma", query: "note"),
                                         data: edits(rows, against: Double(base)), previous: state)
        control.update(state)
        control.view.layoutSubtreeIfNeeded()
        #expect(window.firstResponder === table)
        #expect(control.key(table.selectedRow) == "gamma")
    }
    try apply([["alpha","Note","Updated"]])
    let cell = table.view(atColumn: 1, row: 0, makeIfNecessary: true) as? NSTableCellView
    #expect(cell?.textField?.stringValue == "Updated")
    #expect(table.view(atColumn: 1, row: 1, makeIfNecessary: true) === stable)
    try apply([["alpha","Fault","Gone"],["beta","Note","Arrived"]])
    #expect((0..<table.numberOfRows).compactMap(control.key) == ["beta","gamma"])
    try apply([["alpha","Note","Welcome back"]])
    #expect((0..<table.numberOfRows).compactMap(control.key) == ["alpha","beta","gamma"])
    #expect(table.selectedRow == 2)
}

@MainActor @Test func populatedTableEndsAtLastRowAfterAttachmentAndResize() throws {
    _ = NSApplication.shared
    let model = Element(id: 1, kind: .native) { _,_,_,_,_,_ in }
    let context = NativeContext(model)
    let control = TableControl(context: context)
    let stack = StackControl(context: context)
    let root = WindowContent(frame: NSRect(x: 0, y: 0, width: 400, height: 535))
    let window = NSWindow(contentRect: root.frame, styleMask: [.titled, .fullSizeContentView, .resizable],
                          backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = root
    defer { control.dismantle(); stack.dismantle(); window.close() }
    let table = control.table
    table.style = .plain
    let header = NSTextField(labelWithString: "Ready")
    header.heightAnchor.constraint(equalToConstant: 64).isActive = true
    stack.update(try JSONDecoder().decode(StackControl.Options.self, from: Data(#"{"vertical":true}"#.utf8)))
    let data = packed((0..<145).map { ["key\($0)", "Info", "Message \($0)"] })
    let options = TableControl.Options(columnSpec: spec, revision: 1, selection: "key0", rowHeight: 80, header: false)
    control.update(try TableControl.prepare(options, data: data, previous: nil))
    stack.setChildren([header, control.view])
    root.install(stack.view)
    for height in [535, 850, 220, 535] {
        window.setContentSize(NSSize(width: 400, height: height))
        root.layoutSubtreeIfNeeded()
        let last = table.rect(ofRow: 144)
        #expect(abs(table.bounds.maxY - last.maxY) <= 1)
        let clip = control.scroll.contentView
        clip.scroll(to: NSPoint(x: 0, y: table.bounds.height - clip.bounds.height))
        control.scroll.reflectScrolledClipView(clip)
        root.layoutSubtreeIfNeeded()
        #expect(table.visibleRect.intersects(last))
    }
}

@MainActor @Test func pagedTableJumpsCancelStaleResponsesAndBoundTheCache() throws {
    _ = NSApplication.shared
    var requests: [Int] = [], keys: [String] = []
    let context = NativeContext(mounted: { true }) { text, revision in
        guard let event = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else {
            Issue.record("Malformed page event")
            return
        }
        if let offset = event["value"] as? Int { requests.append(offset) }
        else if let key = event["value"] as? String { keys.append(key) }
        #expect(revision == 1)
    }
    let control = PagedTableControl(context: context)
    let table = control.table
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 360, height: 370),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = control.view
    defer { control.dismantle(); window.close() }
    let total = 1_000_000
    var options = PagedTableControl.Options(columnSpec: spec, total: total, pageSize: 256, revision: 1)
    var data: Data?, state: PagedTableControl.State?
    func apply() throws {
        state = try PagedTableControl.prepare(options, data: data, previous: state)
        control.update(state!)
        control.view.layoutSubtreeIfNeeded()
        control.refresh()
    }
    func respond(_ offset: Int, failed: Bool = false) throws {
        options.pageStart = offset
        options.pageToken = (options.pageToken ?? 0) + 1
        options.failed = failed
        data = failed ? nil : packed((offset..<min(total, offset + 256)).map { ["id-\($0)", "Log", "Row \($0)"] })
        try apply()
    }
    func drain() throws {
        var loops = 0
        while let next = control.requested, loops < 6 {
            try respond(next)
            loops += 1
        }
        #expect(loops <= 4)
        #expect(control.requested == nil)
        #expect(control.pages.count <= 4)
        #expect(control.pages.values.allSatisfy { $0.search.count == 0 })
    }
    func label(_ row: Int, _ col: Int = 0) -> String? {
        (table.view(atColumn: col, row: row, makeIfNecessary: true) as? NSTableCellView)?.textField?.stringValue
    }
    try apply()
    #expect(table.numberOfRows == total)
    #expect(requests == [0])
    #expect(label(0) == "Loading…")
    let placeholder = try #require(table.view(atColumn: 0, row: 0, makeIfNecessary: false))
    try respond(0)
    #expect(placeholder === table.view(atColumn: 0, row: 0, makeIfNecessary: false))
    #expect(label(0) == "Log")
    #expect(label(0, 1) == "Row 0")
    #expect(requests == [0,256])
    table.scrollRowToVisible(total - 1)
    control.refresh()
    let final = (total - 1) / 256 * 256
    #expect(control.requested == final)
    try respond(256)
    #expect(control.pages[256] == nil)
    #expect(table.visibleRect.intersects(table.rect(ofRow: total - 1)))
    table.selectRowIndexes(IndexSet(integer: total - 1), byExtendingSelection: false)
    #expect(keys.isEmpty)
    try drain()
    #expect(label(total - 1, 1) == "Row 999999")
    #expect(keys == ["id-999999"])
    #expect(table.selectedRow == total - 1)
    #expect(window.makeFirstResponder(table))
    let arrow = try #require(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function,.numericPad],
        timestamp: 0, windowNumber: window.windowNumber, context: nil, characters: "\u{F700}",
        charactersIgnoringModifiers: "\u{F700}", isARepeat: false, keyCode: 126))
    table.keyDown(with: arrow)
    #expect(keys.last == "id-999998")
    let previousCount = requests.count
    for i in 1...175 {
        table.scrollRowToVisible(total - i)
        control.refresh()
    }
    #expect(requests.count <= previousCount + 1)
    for index in [453_212, 9, 40_000, 909_098, 16, 600_000] {
        options.targetRow = index
        try apply()
        try drain()
        #expect(control.key(table.selectedRow) == "id-\(index)")
        #expect(keys.last == "id-\(index)")
        #expect(table.visibleRect.intersects(table.rect(ofRow: index)))
        #expect(label(index, 1) == "Row \(index)")
    }
    options.targetRow = 5
    try apply()
    try respond(0, failed: true)
    try drain()
    #expect(control.failed.contains(0))
    #expect(label(5) == "Unavailable")
    options.retryToken = 1
    try apply()
    #expect(control.requested == 0)
    try drain()
    #expect(label(5, 1) == "Row 5")
    #expect(keys.last == "id-5")
    options = PagedTableControl.Options(columnSpec: spec, total: 0, pageSize: 128, revision: 2)
    data = nil
    try apply()
    #expect(table.numberOfRows == 0)
    #expect(table.selectedRow == -1)
    #expect(control.requested == nil)
    #expect(control.pages.isEmpty)
    control.dismantle()
    #expect(table.dataSource == nil)
}

@MainActor @Test func pagedTableChecksExtentOffsetsAndRevisionBounds() throws {
    var options = PagedTableControl.Options(columnSpec: spec, total: 257, pageSize: 128, revision: 1)
    let initial = try PagedTableControl.prepare(options, data: nil, previous: nil)
    let row = packed([["id", "Debug", "Test"]])
    func rejected(_ o: PagedTableControl.Options, _ data: Data?, previous: PagedTableControl.State? = nil) {
        #expect(throws: (any Error).self) { _ = try PagedTableControl.prepare(o, data: data, previous: previous) }
    }
    rejected(options, row)
    options.pageToken = 1
    options.pageStart = 0
    rejected(options, row)
    options.pageStart = 255
    rejected(options, row)
    options.pageStart = 256
    let next = try PagedTableControl.prepare(options, data: row, previous: initial)
    #expect(next.page?.keys == ["id"])
    rejected(options, packed([["other", "Error", "Changed"]]), previous: next)
    options.failed = true
    rejected(options, row)
    rejected(.init(columnSpec: spec, total: 258, pageSize: 128, revision: 1), nil, previous: next)
    rejected(.init(columnSpec: spec, total: 1_000_001, pageSize: 128, revision: 1), nil)
    rejected(.init(columnSpec: spec, total: 257, pageSize: 0, revision: 1), nil)
}

@MainActor @Test func labelsCanOptIntoCopyingWithoutEnablingEditing() throws {
    let model = target()
    let label = LabelControl(context: NativeContext(model))
    let view = try #require(label.view as? NSTextField)
    func apply(_ json: String) throws {
        label.update(try JSONDecoder().decode(LabelControl.Options.self, from: Data(json.utf8)))
    }
    try apply(##"{"text":"#114499","selectable":true}"##)
    #expect(view.isSelectable && !view.isEditable)
    #expect(view.stringValue == "#114499")
    try apply(##"{"text":"#00B58C"}"##)
    #expect(!view.isSelectable && !view.isEditable)
    #expect(view.stringValue == "#00B58C")
}

@MainActor @Test func segmentLabelsAndQueuedActionsReferToTheSameOrder() throws {
    _ = NSApplication.shared
    events = []
    let model = target()
    let instance = SegmentsControl(context: NativeContext(model))
    let control = try #require(instance.view as? NSSegmentedControl)
    defer { withExtendedLifetime(model) {} }
    let first = try SegmentsControl.prepare(.init(labels: ["Day","Nuit 🌙"], selected: 1, revision: 1), data: nil, previous: nil)
    instance.update(first)
    #expect(control.segmentCount == 2)
    #expect(control.label(forSegment: 1) == "Nuit 🌙")
    #expect(control.selectedSegment == 1)
    let labels = ["Nuit 🌙", #"Deep "blue""#, "Day"]
    func reject(_ values: [String], _ selected: Int, _ revision: Int) {
        #expect(throws: (any Error).self) {
            try SegmentsControl.prepare(.init(labels: values, selected: selected, revision: revision),
                                        data: nil, previous: first)
        }
    }
    reject(labels, 0, 1)
    reject(first.labels, 0, 0)
    reject([], 0, 2)
    reject(Array(repeating: "Day", count: 65), 0, 2)
    reject(labels, 3, 2)
    #expect(control.selectedSegment == 1)
    #expect(control.label(forSegment: 1) == "Nuit 🌙")
    let second = try SegmentsControl.prepare(.init(labels: labels, selected: 2, revision: 2), data: nil, previous: first)
    instance.update(second)
    #expect(control === instance.view)
    #expect(control.segmentCount == 3)
    #expect(control.label(forSegment: 1) == #"Deep "blue""#)
    #expect(control.selectedSegment == 2)
    #expect(events.isEmpty)
    control.selectedSegment = 0
    #expect(control.sendAction(control.action, to: control.target))
    #expect(events.count == 1)
    #expect(events.last?.0 == "onChange")
    #expect(events.last?.1 == 2)
    #expect(events.last?.2 == "0")
    let third = try SegmentsControl.prepare(.init(labels: labels, selected: 1, revision: 2), data: nil, previous: second)
    instance.update(third)
    #expect(control.selectedSegment == 1)
    instance.dismantle()
    #expect(control.target == nil && control.action == nil)
}
