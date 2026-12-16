import AppKit
import QuartzCore
@testable import ForeignViewsNative

struct Results: Encodable {
    var mountMs = 0.0
    var applyMs: [Double] = []
    var layoutMs: [Double] = []
}

@MainActor func run(_ path: String, expected: Int) throws -> Results {
    let mount = try Data(contentsOf: URL(fileURLWithPath: path + ".mount"))
    let changes = try Data(contentsOf: URL(fileURLWithPath: path + ".bin"))
    NSApplication.shared.setActivationPolicy(.accessory)
    let window = NSWindow(contentRect: NSRect(x: 12, y: 20, width: 780, height: 441), styleMask: [.titled],
                          backing: .buffered, defer: false)
    window.title = "Foreign Views  ·  Editing one Logbook row"
    window.isReleasedWhenClosed = false
    let tree = Tree(registry: try NativeRegistry.installed()) { _,_,_,_,_,_ in }
    let content = WindowContent(frame: window.contentView!.bounds)
    window.contentView = content
    tree.content = content
    window.orderBack(nil)
    defer { tree.dispose(); window.close() }
    func display() {
        content.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        CATransaction.flush()
    }
    var result = Results()
    let start = CACurrentMediaTime()
    try mount.withUnsafeBytes { try tree.apply($0) }
    display()
    result.mountMs = (CACurrentMediaTime() - start) * 1000
    guard let item = tree.root.children.first, let control = item.projection?.control as? TableControl,
          control.table.numberOfRows == expected, window.makeFirstResponder(control.table),
          let stable = control.table.view(atColumn: 3, row: 4, makeIfNecessary: false) else {
        throw WireError.invalid("table mount or focus")
    }
    try changes.withUnsafeBytes { bytes in
        var reader = Reader(data: bytes)
        while reader.remaining > 0 {
            let input = try reader.bytes()
            let i = result.applyMs.count
            // An invalid suffix must roll back a valid row change that was
            // already decoded, including its page of derived search strings.
            if i == 0 {
                let state = item.recipe?.state as? TableControl.State
                var rejected = false
                do { try (input + [0]).withUnsafeBytes { try tree.apply($0) } }
                catch { rejected = true }
                guard rejected, let state, state.records === (item.recipe?.state as? TableControl.State)?.records,
                      !state.records.search[5].contains("revised") else { throw WireError.invalid("non-atomic patch") }
            }
            try autoreleasepool {
                let t = CACurrentMediaTime()
                try input.withUnsafeBytes { try tree.apply($0) }
                let applied = CACurrentMediaTime()
                display()
                result.layoutMs.append((CACurrentMediaTime() - applied) * 1000)
                result.applyMs.append((applied - t) * 1000)
                guard control.table.selectedRow == 5, window.firstResponder === control.table,
                      stable === control.table.view(atColumn: 3, row: 4, makeIfNecessary: false),
                      let cell = control.table.view(atColumn: 3, row: 5, makeIfNecessary: false) as? NSTableCellView,
                      cell.textField?.stringValue == "Revised \(i)" else { throw WireError.invalid("wrong visible row or focus") }
            }
        }
    }
    return result
}

do {
    let result = try run(CommandLine.arguments[1], expected: Int(CommandLine.arguments[2])!)
    print(String(decoding: try JSONEncoder().encode(result), as: UTF8.self))
} catch {
    FileHandle.standardError.write(Data("Table edit benchmark failed: \(error)\n".utf8))
    exit(1)
}
