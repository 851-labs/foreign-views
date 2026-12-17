// Run via swift docs/tests/Reader.swift <site origin or exported HTML path>.
// No NSWindow, persistent browser state or interaction with the user's clipboard.
import AppKit
import WebKit

@MainActor
final class FrameClock: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor (Any?, String?) -> Void) {
        Task {
            try? await Task.sleep(for: .milliseconds(16))
            replyHandler(true, nil)
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

@MainActor
func exercise(_ url: URL, width: Int, script: String, noScript: Bool) async throws {
    let config = WKWebViewConfiguration()
    config.defaultWebpagePreferences.allowsContentJavaScript = !noScript
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addScriptMessageHandler(FrameClock(), contentWorld: .page, name: "frame")
    // WebKit suspends frames without a window. Install a test clock before
    // any component captures requestAnimationFrame for dismissal and focus.
    config.userContentController.addUserScript(WKUserScript(source: """
        (() => {
          let next = 0;
          const pending = new Map();
          window.requestAnimationFrame = fn => {
            const id = ++next;
            pending.set(id, fn);
            window.webkit.messageHandlers.frame.postMessage(null).then(() => {
              pending.get(id)?.(performance.now());
              pending.delete(id);
            });
            return id;
          };
          window.cancelAnimationFrame = id => pending.delete(id);
        })();
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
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
    // Change only this windowless view. The page must follow without reloading.
    if width > 900 && !noScript {
        for dark in [false, true, false] {
            view.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
            _ = try await view.callAsyncJavaScript("""
                const media = matchMedia("(prefers-color-scheme: dark)");
                const deadline = performance.now() + 5000;
                while (media.matches !== dark || !document.querySelector(".snippet pre")) {
                  if (performance.now() > deadline) throw Error("System appearance did not change");
                  await new Promise(requestAnimationFrame);
                }
                const color = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
                const white = "rgb(255, 255, 255)";
                if (color("body") !== (dark ? "rgb(23, 23, 24)" : white) ||
                    color(".snippet pre") !== (dark ? "rgb(26, 26, 28)" : white)) {
                  throw Error("Page or code colors did not follow system appearance");
                }
                """, arguments: ["dark": dark], in: nil, contentWorld: .page)
        }
    }
    let result = try await view.callAsyncJavaScript(script, arguments: ["noScript": noScript], in: nil, contentWorld: .page)
    guard let checks = result as? Int, checks > 0 else {
        throw NSError(domain: "Reader", code: 1, userInfo: [NSLocalizedDescriptionKey: "Missing test result"])
    }
    let label = noScript ? "\(url.path) without JS · " : url.fragment.map { "#\($0) · " } ?? ""
    print("\(width) px · \(label)\(checks) checks passed")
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

@MainActor @Sendable
func run(_ url: URL, width: Int, script: String, noScript: Bool = false) async {
    do {
        try await exercise(url, width: width, script: script, noScript: noScript)
    } catch {
        let error = error as NSError
        let line = error.userInfo["WKJavaScriptExceptionLineNumber"].map { "line \($0) · " } ?? ""
        print("\(width) px · \(line)\(error.userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
        exit(1)
    }
}

Task { @MainActor in
    // Each width has a separate, windowless view. Let WebKit run their timers
    // together so background timer throttling does not add up across widths.
    async let desktop: Void = run(url, width: 1320, script: script)
    async let tablet: Void = run(url, width: 780, script: script)
    async let mobile: Void = run(url, width: 390, script: script)
    async let compact: Void = run(url, width: 320, script: script)
    // Only the hosted site has server-rendered HTML before hydration.
    if !url.isFileURL {
        for path in ["shipping", "apps"] {
            await run(url.appendingPathComponent(path), width: 390, script: script, noScript: true)
        }
    }
    // Start with no prior reader state for each kind of shared URL.
    for (path, anchor, offline, focus, selector) in [
        ("/api/packages/swiftui/solid", "ListProps--children", "api-packages-swiftui-solid--ListProps--children",
         "ListProps--children", ".members[data-open] #ListProps--children"),
        ("/api/packages/appkit", "NSWindow--contentView", "api-packages-appkit--NSWindow--contentView",
         "NSWindow--contentView", ".members[data-open] #NSWindow--contentView"),
        ("/", "starter-solid", "starter-solid", "new-project", "#starter-solid"),
        ("/apps", "mail-action", "mail-action", "mail-action", "[data-example=mail] #mail-action"),
        ("/apps", "inspect-demo", "inspect-demo", "inspect-demo", "[data-example=inspector]"),
    ] {
        var page = URLComponents(url: url, resolvingAgainstBaseURL: true)!
        if !url.isFileURL { page.path = path }
        page.fragment = url.isFileURL ? offline : anchor
        await run(page.url!, width: 390, script: """
            const deadline = performance.now() + 10000;
            while (document.activeElement?.id !== "\(focus)" || !document.querySelector("\(selector)")?.offsetHeight) {
              if (performance.now() > deadline) throw Error("Direct link failed at " + location.href);
              await new Promise(requestAnimationFrame);
            }
            return 1;
            """)
    }
    _ = await (desktop, tablet, mobile, compact)
    exit(0)
}
Task { @MainActor in
    try? await Task.sleep(for: .seconds(150))
    print("Reader test timed out")
    exit(1)
}
app.run()
