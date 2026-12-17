#if !FV_OMIT_WEB
import SwiftUI
import WebKit

// A page is owned by one host element. Local script execution is opt-in.
// The bridge carries just strings and never exposes the FFI interface.
struct LocalWebView: NSViewRepresentable {
    let element: Element
    let props: Props

    @MainActor final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        weak var element: Element?
        var html: String?
        var interactive = false
        var loaded = false
        var pending: String?
        var previous: String?
        var navigation: WKNavigation?

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard interactive, message.frameInfo.isMainFrame,
                  let text = message.body as? String, text.utf8.count <= 65_536 else { return }
            element?.emit(.message, text: text)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     preferences: WKWebpagePreferences,
                     decisionHandler: @escaping @MainActor (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
            preferences.allowsContentJavaScript = interactive
            let local = action.request.url?.absoluteString == "about:blank" && action.navigationType == .other
            decisionHandler(local ? .allow : .cancel, preferences)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            guard navigation === self.navigation else { return }
            loaded = true
            deliver(to: webView)
        }

        func deliver(to view: WKWebView) {
            guard interactive, loaded, let payload = pending, payload != previous else { return }
            previous = payload
            view.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('foreignViews', {detail: payload}))",
                arguments: ["payload": payload], in: nil, in: .page, completionHandler: nil)
        }
    }
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.add(context.coordinator, name: "foreignViews")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.underPageBackgroundColor = .clear
        return view
    }

    func updateNSView(_ view: WKWebView, context: Context) {
        let bridge = context.coordinator
        bridge.element = element
        let html = props.html ?? ""
        let interactive = props.interactive == true
        bridge.pending = props.payload
        if bridge.html != html || bridge.interactive != interactive {
            bridge.html = html
            bridge.interactive = interactive
            bridge.loaded = false
            bridge.previous = nil
            let script = interactive ? "'unsafe-inline'" : "'none'"
            let policy = """
            <meta charset="utf-8">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src \(script); base-uri 'none'; form-action 'none'">
            """
            bridge.navigation = view.loadHTMLString(policy + html, baseURL: nil)
        }
        bridge.deliver(to: view)
    }

    static func dismantleNSView(_ view: WKWebView, coordinator: Coordinator) {
        view.stopLoading()
        view.navigationDelegate = nil
        view.configuration.userContentController.removeScriptMessageHandler(forName: "foreignViews")
    }
}
#endif
