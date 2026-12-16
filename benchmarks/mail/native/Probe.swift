import AppKit
import ForeignViewsModules
import QuartzCore

/// The probe is a sibling of Mail's unchanged table. It can observe only
/// public AppKit state and events. This target is absent from every demo.
@MainActor final class Probe: NSObject, NativeComponent {
    typealias Options = ProbeOptions
    let field = NSTextField(labelWithString: "")
    var view: NSView { field }
    private let events: ProbeEvents
    private var stage: String?
    private weak var window: NSWindow?
    private weak var table: NSTableView?
    private var link: CADisplayLink?
    private var lines: [MailLine] = []
    private var trial = MailTrial()
    private var previousTick = 0.0
    private var keyStart = 0.0
    private var keyPending = false
    private var samples: [ObjectIdentifier: CellSample] = [:]
    private var oldMenu: NSMenu?
    private var oldCell: NSView?

    init(context: NativeContext) {
        events = ProbeEvents(context: context)
        super.init()
        field.alignment = .center
        field.font = .monospacedSystemFont(ofSize: 11, weight: .medium)
        field.lineBreakMode = .byTruncatingTail
        field.maximumNumberOfLines = 1
    }

    func dismantle() {
        link?.invalidate()
        link = nil
        oldMenu = nil
        oldCell = nil
        stage = "closed"
    }

    private func attempt(_ job: () throws -> Void) {
        guard stage != "closed" else { return }
        do { try job() }
        catch { events.onFailure(String(describing: error)); dismantle() }
    }

    private func after(_ delay: Double = 0, _ job: @escaping @MainActor (Probe) throws -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self else { return }
            self.attempt { try job(self) }
        }
    }

    func update(_ options: Options) {
        let old = stage
        stage = options.stage
        field.stringValue = options.status
        // Finish the current transaction first so the selection, any mark
        // changes, the status field and commands are all observable.
        after { probe in try probe.committed(options, old: old) }
    }

    private func committed(_ options: Options, old: String?) throws {
        if old == nil { return try mount() }
        guard let table else { throw InvalidTrial("Table detached") }
        try display()
        switch options.stage {
        case "armed" where old == "boot":
            try check(window?.firstResponder === table, "Focus command failed")
            after(0.45) { try $0.startIdle() }
        case "armed":
            let elapsed = (CACurrentMediaTime() - keyStart) * 1000
            let row = trial.highlightMs.count
            try check(keyPending && options.selection == lines[row].id && table.selectedRow == row, "Stale acknowledgement")
            try check(options.status.hasPrefix("#" + String(lines[row].id) + " "), "Wrong status label")
            trial.responseMs.append(elapsed)
            keyPending = false
            try validateVisible(lines, selected: row, readThrough: row)
        default: try verifyAction(options)
        }
    }

    private func display() throws {
        guard let window, let content = window.contentView else { throw InvalidTrial("Missing window") }
        content.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        CATransaction.flush()
    }

    private func mount() throws {
        guard let window = field.window, let content = window.contentView else { throw InvalidTrial("Probe not mounted") }
        self.window = window
        try display()
        func find(_ view: NSView) -> NSTableView? {
            if let table = view as? NSTableView { return table }
            for child in view.subviews { if let table = find(child) { return table } }
            return nil
        }
        guard let table = find(content), table.numberOfRows == 145 else { throw InvalidTrial("Missing initial list") }
        self.table = table
        trial.width = table.visibleRect.width
        trial.height = table.visibleRect.height
        try check(trial.width == 400 && trial.height == 471 && abs(table.visibleRect.minY) < 1,
                  "Unexpected initial viewport \(table.visibleRect)")
        try checkExtent(table)
        try check(table.view(atColumn: 0, row: 0, makeIfNecessary: false) != nil, "Empty initial window")
        events.onStep("armed")
        let reference = ProcessInfo.processInfo.environment["FOREIGN_VIEWS_MAIL_REFERENCE"] ?? ""
        lines = try JSONDecoder().decode([MailLine].self, from: Data(reference.utf8))
        try check(lines.count == table.numberOfRows, "Fixture size")
    }

    private func checkExtent(_ table: NSTableView) throws {
        let last = table.rect(ofRow: table.numberOfRows - 1)
        try check(abs(last.maxY - table.bounds.maxY) <= 1,
                  "Extra rows \(last), viewport \(table.visibleRect), bounds \(table.bounds), content insets \(String(describing: table.enclosingScrollView?.contentInsets)), clip \(String(describing: table.enclosingScrollView?.contentView.bounds))")
    }

    private func startIdle() throws {
        trial.startMiB = try footprint()
        let start = CACurrentMediaTime(), before = try cpu()
        after(1) { probe in
            probe.trial.idleCPUMs = try cpu() - before
            probe.trial.idleMs = (CACurrentMediaTime() - start) * 1000
            try probe.startClock()
        }
    }

    private func startClock() throws {
        guard let screen = window?.screen else { throw InvalidTrial("No display") }
        trial.maxRefreshHz = screen.maximumFramesPerSecond
        let clock = screen.displayLink(target: self, selector: #selector(tick(_:)))
        link = clock
        clock.add(to: .main, forMode: .common)
    }

    @objc private func tick(_ clock: CADisplayLink) {
        attempt {
            try autoreleasepool {
                let start = CACurrentMediaTime()
                defer { previousTick = clock.targetTimestamp }
                if previousTick == 0 { return }
                let gap = (clock.targetTimestamp - previousTick) * 1000
                if trial.calibration.count < 24 {
                    trial.calibration.append(gap)
                } else if trial.jumps.count < 120 {
                    let jump = trial.steps.count == 120
                    let index = jump ? (47 * (trial.jumps.count + 1)) % 120 : trial.steps.count + 1
                    try scroll(to: index)
                    let end = CACurrentMediaTime()
                    let frame = Frame(gapMs: gap, budgetMs: (clock.targetTimestamp - clock.timestamp) * 1000,
                                      submitMs: (end - start) * 1000, remainingMs: (clock.targetTimestamp - end) * 1000)
                    if jump { trial.jumps.append(frame) } else { trial.steps.append(frame) }
                } else if trial.scrolledMiB == 0 {
                    trial.scrolledMiB = try footprint()
                    try check(table?.selectedRow == 0, "Scroll changed selection")
                } else if !keyPending {
                    if trial.highlightMs.count < 100 {
                        try selectNext(target: clock.targetTimestamp)
                    } else {
                        clock.invalidate()
                        link = nil
                        try verify()
                    }
                }
            }
        }
    }

    /// Use identical fractional offsets for adjacent scrolling and large jumps.
    /// Validate the exact requested position even in the timed pass.
    private func scroll(to index: Int) throws {
        guard let table, let scroll = table.enclosingScrollView else { throw InvalidTrial("Missing clip view") }
        if index == 120 { try checkExtent(table) }
        let distance = table.bounds.height - table.visibleRect.height
        try check(distance > 8000, "Insufficient scroll range")
        let y = (distance * CGFloat(index) / 120).rounded()
        scroll.contentView.scroll(to: NSPoint(x: 0, y: y))
        scroll.reflectScrolledClipView(scroll.contentView)
        try display()
        if index == 120 {
            try check(table.visibleRect.intersects(table.rect(ofRow: table.numberOfRows - 1)), "Missing final message")
        }
        try check(abs(table.visibleRect.minY - y) <= 1, "Clip failed to reach \(y)")
    }

    private func selectNext(target: CFTimeInterval) throws {
        guard let table, let window, window.firstResponder === table else { throw InvalidTrial("Lost table focus") }
        let expected = trial.highlightMs.count + 1
        guard let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.function, .numericPad],
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
            characters: "\u{F701}", charactersIgnoringModifiers: "\u{F701}", isARepeat: expected > 1, keyCode: 125)
        else { throw InvalidTrial("No arrow key event") }
        keyPending = true
        keyStart = CACurrentMediaTime()
        table.keyDown(with: event)
        try display()
        trial.highlightMs.append((CACurrentMediaTime() - keyStart) * 1000)
        trial.keyTargetMs.append((target - keyStart) * 1000)
        let frame = table.rect(ofRow: expected)
        try check(table.selectedRow == expected && table.visibleRect.insetBy(dx: -1, dy: -1).contains(frame),
                  "Selection hidden at \(expected), viewport \(table.visibleRect), frame \(frame)")
    }

    private func validateVisible(_ records: [MailLine], selected: Int, readThrough: Int = .max,
                                 flagged: Int? = nil) throws {
        guard let table else { throw InvalidTrial("Missing table") }
        try check(table.numberOfRows == records.count && window?.firstResponder === table, "Count or focus changed")
        let visible = table.visibleRect, range = table.rows(in: visible)
        try check(range.length > 0 && visible.width > 0, "No visible rows, stage \(stage ?? "?"), selected \(selected), rect \(visible), bounds \(table.bounds), range \(range)")
        for i in range.location..<NSMaxRange(range) {
            let rect = table.rect(ofRow: i)
            guard rect.intersects(visible) else { continue }
            if rect.minY < visible.minY || rect.maxY > visible.maxY { trial.partialChecks += 1 }
            guard records.indices.contains(i),
                  let row = table.rowView(atRow: i, makeIfNecessary: false),
                  let cell = table.view(atColumn: 0, row: i, makeIfNecessary: false)
            else { throw InvalidTrial("Missing cell at \(i)") }
            let record = records[i]
            let unread = record.unread && i > readThrough
            let expected = (unread ? "Unread, " : "") + (flagged == record.id ? "Flagged, " : "") + record.title
            let value = cell.accessibilityValue() as? String
            try check(value == expected, "Stale value at \(i). Expected \(expected), found \(String(describing: value))")
            try check(cell.accessibilityRole() == .cell, "Missing AX cell at \(i)")
            try check((i == selected) == row.isSelected, "Wrong selection at \(i)")
            let address = ObjectIdentifier(cell)
            if let old = samples[address], old.cell === cell, old.id != record.id { trial.reusedCells += 1 }
            samples[address] = CellSample(cell, record.id)
            trial.visibleChecks += 1
        }
    }

    // Replay outside the timing pass. These assertions do not manufacture a
    // missing cell, read internal table state or invoke a global keyboard API.
    private func verify() throws {
        guard let table else { throw InvalidTrial("No table to verify") }
        for jump in [false, true] {
            for i in 1...120 {
                try autoreleasepool {
                    try scroll(to: jump ? (47 * i) % 120 : i)
                    try validateVisible(lines, selected: 100)
                }
            }
        }
        try check(trial.reusedCells > 0 && trial.partialChecks > 0, "No reuse or partial rows")
        let accessible: NSView = table
        let rows = accessible.accessibilityRows() ?? []
        try check(accessible.accessibilityRole() == .table && rows.count == lines.count &&
                  !(accessible.accessibilityVisibleRows() ?? []).isEmpty, "Missing AX table rows")
        accessible.setAccessibilitySelectedRows([rows[1]])
        let selected = accessible.accessibilitySelectedRows() ?? []
        try check(selected.count == 1 && (selected[0] as? NSObject)?.isEqual(rows[1]) == true, "AX selection failed")
        trial.axSelections += 1
    }

    private func menu(at row: Int) throws -> NSMenu {
        guard let table, let window else { throw InvalidTrial("Missing menu target") }
        let frame = table.rect(ofRow: row)
        guard let click = NSEvent.mouseEvent(with: .rightMouseDown,
            location: table.convert(NSPoint(x: frame.midX, y: frame.midY), to: nil),
            modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
            context: nil, eventNumber: 0, clickCount: 1, pressure: 1),
              let menu = table.menu(for: click) else { throw InvalidTrial("No menu for row \(row)") }
        return menu
    }

    private func choose(_ title: String, in menu: NSMenu) throws {
        let index = menu.indexOfItem(withTitle: title)
        try check(index >= 0, "Missing action \(title)")
        menu.performActionForItem(at: index)
    }

    private func verifyAction(_ options: Options) throws {
        guard let table else { throw InvalidTrial("No table") }
        switch options.stage {
        case "accessibility":
            try validateVisible(lines, selected: 1)
            guard let cell = table.view(atColumn: 0, row: 0, makeIfNecessary: false),
                  cell.accessibilityPerformPress() else { throw InvalidTrial("AX cell activation failed") }
            trial.axSelections += 1
        case "press":
            try validateVisible(lines, selected: 0)
            oldCell = table.view(atColumn: 0, row: 0, makeIfNecessary: false)
            try choose("Flag Message", in: menu(at: 0))
        case "marked":
            try check(oldCell === table.view(atColumn: 0, row: 0, makeIfNecessary: false), "Flag replaced the cell")
            oldCell = nil
            try validateVisible(lines, selected: 0, flagged: lines[0].id)
            oldMenu = try menu(at: 0)
            events.onStep("narrow")
        case "narrow":
            try validateVisible([lines[1]], selected: -1)
            if let menu = oldMenu { try choose("Move to Trash", in: menu) }
            oldMenu = nil
            events.onStep("restore")
        case "restore":
            try validateVisible(lines, selected: 1, flagged: lines[0].id)
            events.onStep("reverse")
        case "reverse":
            try validateVisible(lines.reversed(), selected: lines.count - 2, flagged: lines[0].id)
            try check(table.visibleRect.intersects(table.rect(ofRow: lines.count - 2)), "Reordered selection invisible")
            trial.endMiB = try footprint()
            let bytes = try JSONEncoder().encode(trial)
            events.onResult(String(decoding: bytes, as: UTF8.self))
        default: throw InvalidTrial("Unknown stage " + options.stage)
        }
    }
}
