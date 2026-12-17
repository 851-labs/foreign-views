// Run via swift docs/tests/Reader.swift <site origin or exported HTML path>.
// No NSWindow, persistent browser state or interaction with the user's clipboard.
import AppKit
import WebKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

@MainActor
func exercise(_ url: URL, width: Int, script: String) async throws {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    let frame = NSRect(x: 0, y: 0, width: width, height: width > 900 ? 920 : 844)
    let view = WKWebView(frame: frame, configuration: config)
    if url.isFileURL {
        view.loadFileURL(url, allowingReadAccessTo: url)
    } else {
        view.load(URLRequest(url: url, timeoutInterval: 30))
    }
    while view.isLoading || view.url == nil {
        try await Task.sleep(for: .milliseconds(50))
    }
    let result = try await view.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page)
    guard let checks = result as? Int, checks > 0 else {
        throw NSError(domain: "Reader", code: 1, userInfo: [NSLocalizedDescriptionKey: "Missing test result"])
    }
    print("\(width) px · \(checks) checks passed")
}

guard CommandLine.arguments.count == 2 else {
    print("Usage: swift docs/tests/Reader.swift <site origin or exported HTML path>")
    exit(2)
}
let path = CommandLine.arguments[1]
let url = URL(string: path).flatMap { ["http", "https"].contains($0.scheme) ? $0 : nil }
    ?? URL(fileURLWithPath: path).standardizedFileURL
let test = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("reader.js")
let script = try String(contentsOf: test, encoding: .utf8)

Task { @MainActor in
    for width in [1320, 390, 320] {
        do {
            try await exercise(url, width: width, script: script)
        } catch {
            let error = error as NSError
            print("\(width) px · \(error.userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            exit(1)
        }
    }
    exit(0)
}
Task { @MainActor in
    try? await Task.sleep(for: .seconds(150))
    print("Reader test timed out")
    exit(1)
}
app.run()
