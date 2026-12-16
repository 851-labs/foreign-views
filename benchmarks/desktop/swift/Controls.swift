import AppKit

// Use local accessibility actions and the hidden window's own responder chain.
// No global input events or accessibility permissions are needed.
@MainActor func verifyControls(in host: NSView) {
    let window = host.window!
    var nodes: [String: AnyObject] = [:]

    func collect(_ node: AnyObject) {
        switch node.accessibilityRole?() {
        case .staticText:
            if let text: String = node.accessibilityValue?() { nodes[text] = node }
        case .button, .slider:
            if let label = node.accessibilityLabel?() { nodes[label] = node }
        default: break
        }
        for child in node.accessibilityChildren?() ?? [] { collect(child as AnyObject) }
    }

    func fail(_ name: String) -> Never {
        FileHandle.standardError.write(Data("Unexpected Pulse control state for \(name)\n".utf8))
        exit(1)
    }

    @discardableResult func expect(_ name: String, _ selected: Bool? = nil) -> AnyObject {
        let deadline = ContinuousClock.now + .seconds(2)
        repeat {
            if let node = nodes[name], selected == nil || node.isAccessibilitySelected?() == selected { return node }
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.005))
            host.layoutSubtreeIfNeeded()
            nodes.removeAll(keepingCapacity: true)
            collect(host)
        } while ContinuousClock.now < deadline
        fail(name)
    }

    func press(_ name: String) {
        guard expect(name).accessibilityPerformPress?() == true else { fail(name) }
        nodes.removeAll(keepingCapacity: true)
    }

    func shortcut(_ key: String, _ code: UInt16, _ flags: NSEvent.ModifierFlags) {
        guard let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: flags,
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
            characters: key, charactersIgnoringModifiers: key, isARepeat: false, keyCode: code),
            window.performKeyEquivalent(with: event) else { fail(key) }
        nodes.removeAll(keepingCapacity: true)
    }

    func initial() {
        expect("24 active pads")
        expect("108")
        expect("Play")
        let scores = ["Coral": "x...x...x...x...", "Gold": "..x...xx..x...x.",
                      "Mint": "x.x.x.x.x.x.x.x.", "Iris": ".x..xx...x.xx..x"]
        for (name, score) in scores {
            expect("Mute \(name)")
            for (index, note) in score.enumerated() { expect("\(name) step \(index + 1)", note == "x") }
        }
        for step in 1...16 { expect("Jump to step \(step)", step == 1) }
    }

    expect("Light sequencer")
    initial()
    press("Coral step 1")
    expect("23 active pads")
    expect("Coral step 1", false)
    press("Mute Mint")
    expect("15 active pads")
    expect("Mint step 1", true)
    press("Unmute Mint")
    expect("23 active pads")
    press("Jump to step 5")
    expect("Jump to step 5", true)
    press("Clear")
    expect("0 active pads")
    press("Iris step 16")
    expect("1 active pad")
    press("Shift")
    expect("Iris step 1", true)
    expect("Iris step 16", false)
    expect("Tempo").setAccessibilityValue?(NSNumber(value: 120))
    expect("120")
    press("Play")
    expect("Pause")
    expect("Jump to step 5", false)
    press("Pause")
    expect("Play")
    shortcut(" ", 49, [])
    expect("Pause")
    press("Mute Coral")
    press("Reset")
    initial()
    press("Clear")
    expect("0 active pads")
    shortcut("r", 15, [.command, .shift])
    initial()
}
