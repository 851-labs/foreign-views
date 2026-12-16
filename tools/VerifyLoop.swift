import AppKit

// A test-only observer in the process that owns the window. No system
// accessibility permissions, keyboard injection or global monitors.
@MainActor private final class Probe: NSObject {
    static let shared = Probe()
    private var will = 0
    private var did = 0
    private var started = false
    private var wantsRun = false
    private weak var tested: NSWindow?
    private var quitAt: ContinuousClock.Instant?
    private let action = ProcessInfo.processInfo.environment["FV_TEST_QUIT"]

    func install(worker: Bool) {
        wantsRun = worker
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(begin), name: NSApplication.willFinishLaunchingNotification, object: nil)
        center.addObserver(self, selector: #selector(ready), name: NSApplication.didFinishLaunchingNotification, object: nil)
        center.addObserver(self, selector: #selector(terminating), name: NSApplication.willTerminateNotification, object: nil)
        center.addObserver(self, selector: #selector(opened), name: NSWindow.didBecomeKeyNotification, object: nil)
    }
    @objc private func begin() { will += 1 }
    @objc private func ready() { did += 1 }

    @objc private func terminating() {
        if let quitAt {
            let duration = quitAt.duration(to: .now)
            check(duration >= .milliseconds(1900) && duration < .seconds(5), "Unexpected quit timeout")
        }
        check(tested?.contentView == nil, "The window still owns its content")
        if ProcessInfo.processInfo.environment["FV_TEST_HOST"] != "jsc" {
            check(NSApp.delegate == nil, "The Bun window left its application delegate installed")
        }
        FileHandle.standardOutput.write(Data("Verified termination\n".utf8))
    }

    private func find<T: NSView>(_ type: T.Type, in root: NSView) -> T? {
        if let match = root as? T, !(match is NSButton) || (match as? NSButton)?.title == "Count 0" { return match }
        for child in root.subviews {
            if let found = find(type, in: child) { return found }
        }
        return nil
    }

    private func check(_ ok: Bool, _ message: String) {
        if !ok {
            FileHandle.standardError.write(Data(("Event loop failed. " + message + "\n").utf8))
            exit(1)
        }
    }

    @objc private func opened(_ note: Notification) {
        guard !started, let window = note.object as? NSWindow, window.title == "Event loop test" else { return }
        started = true
        tested = window
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(700))
            if action == "blocked" {
                quitAt = .now
                NSApp.terminate(nil)
                return
            }
            guard let root = window.contentView,
                let field = find(NSSearchField.self, in: root),
                let button = find(NSButton.self, in: root) else {
                check(false, "Missing controls")
                return
            }
            check(window.makeFirstResponder(field), "Unable to focus search")
            guard let editor = field.currentEditor() as? NSTextView else {
                check(false, "Missing editor")
                return
            }
            editor.setSelectedRange(NSRange(location: 1, length: 3))
            for i in 1...3 {
                if wantsRun { check(NSApp.isRunning, "Missing AppKit event loop") }
                check(will == 1 && did == 1, "Launch notifications \(will), \(did)")
                check(button.title == "Count \(i - 1)", "Unexpected button title \(button.title)")
                if i == 2 { window.setContentSize(NSSize(width: 430, height: 230)) }
                _ = button.sendAction(button.action, to: button.target)
                try? await Task.sleep(for: .milliseconds(550))
                check(button.title == "Count \(i)", "Missing response \(i)")
                check(window.firstResponder === editor && editor.selectedRange() == NSRange(location: 1, length: 3),
                      "Selection or focus changed")
            }
            FileHandle.standardOutput.write(Data("Verified event loop\n".utf8))
            switch action {
            case "task":
                NSApp.terminate(nil)
            case "event":
                RunLoop.main.perform(inModes: [.default]) {
                    MainActor.assumeIsolated { NSApp.terminate(nil) }
                }
            default:
                window.performClose(nil)
            }
        }
    }
}

@MainActor @_cdecl("verify_loop")
public func observe(_ worker: Int32) {
    Probe.shared.install(worker: worker == 1)
}
