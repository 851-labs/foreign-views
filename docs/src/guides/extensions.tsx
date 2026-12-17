import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Extensions() {
  return (
    <article id="extensions">
      <h1>Custom controls</h1>
      <p>Build an inbox search with an AppKit field, a SwiftUI unread filter and a Swift service. Keep the newest results on screen even if an older search finishes late.</p>

      <h2 id="extensions-choice">Choose between a declaration and a custom control</h2>
      <p>Run these commands at the <GuideLink id="setup">SDK checkout root</GuideLink>. The first lists the properties of a system switch. The other two print checked <GuideLink id="native-modules">module declarations</GuideLink> for AppKit and SwiftUI without writing any project files.</p>
      <Snippet>{`bun run appkit NSSwitch
bun run appkit NSSwitch --bind state --emit
bun run swiftui Toggle --emit`}</Snippet>
      <p>For a standalone switch, follow the <GuideLink id="module-initializers">generated Preferences example</GuideLink>. For a standard search field, use <GuideLink id="api-appkit-ns-search-field">NSSearchField</GuideLink> directly. In BadgeLab, a custom control manages the field’s delegate and a SwiftUI group combines the switch with the results.</p>

      <h2 id="extensions-contract">Describe the inbox</h2>
      <p>Use a fresh <code>apps/BadgeLab</code> directory. Run all commands from the checkout root and save the five files below relative to <code>apps/BadgeLab</code>.</p>
      <Snippet>mkdir -p apps/BadgeLab/native</Snippet>
      <p>The <GuideLink id="api-config-foreign-views">app manifest</GuideLink> points at a trusted local directory. Its <GuideLink id="api-config-module">module manifest</GuideLink> names a Swift target, its handwritten source and the interfaces that TypeScript can use.</p>
      <Snippet file="foreign-views.json">{`{ "modules": ["./native"] }`}</Snippet>
      <Snippet file="native/module.json">{`{
  "module": "BadgeControls",
  "sources": ["Badge.swift"],
  "views": [
    {
      "name": "inbox.search@1",
      "type": "InboxSearch",
      "kind": "appkit",
      "props": { "hint": "string" },
      "events": { "onQuery": "string" }
    },
    {
      "name": "inbox.badge@1",
      "type": "Badge",
      "kind": "swiftui",
      "props": { "title": "string", "unread": "boolean" },
      "events": { "onFilter": "boolean" },
      "bindings": { "unread": "onFilter" },
      "children": true
    }
  ],
  "services": [{
    "name": "inbox.index@1",
    "type": "InboxIndex",
    "records": { "Query": { "text": "string", "unread": "boolean" } },
    "methods": { "search": { "input": "Query", "output": "string[]" } }
  }]
}`}</Snippet>
      <p><code>onQuery</code> reports an edit. The field keeps the insertion point and its text. The <GuideLink id="module-bindings">binding</GuideLink> works in both directions. SwiftUI writes <code>unread</code> immediately and TypeScript decides whether to keep it. The service takes both values in a single request.</p>

      <h2 id="extensions-swift">Implement the controls and service</h2>
      <p>Put these three types in the same file. The generator supplies the options, event senders, bindings and <code>InboxIndexQuery</code>. Keep the stored properties of <code>Badge</code> in the order shown so the generated factory can call its Swift initializer.</p>
      <Snippet file="native/Badge.swift">{`import AppKit
import ForeignViewsModules
import SwiftUI

@MainActor final class InboxSearch: NSObject, NativeComponent, NSSearchFieldDelegate {
    typealias Options = InboxSearchOptions
    private let field = NSSearchField()
    private let events: InboxSearchEvents
    var view: NSView { field }

    init(context: NativeContext) {
        events = InboxSearchEvents(context: context)
        super.init()
        field.delegate = self
        field.setAccessibilityLabel("Search subjects")
    }

    func update(_ options: Options) { field.placeholderString = options.hint }

    func controlTextDidChange(_ notification: Notification) {
        events.onQuery(field.stringValue)
    }

    func dismantle() { field.delegate = nil }
}

struct Badge: View {
    let options: BadgeOptions
    let events: BadgeEvents
    let bindings: BadgeBindings
    let children: NativeChildren

    var body: some View {
        GroupBox(options.title) {
            VStack(alignment: .leading, spacing: 12) {
                Toggle("Unread only", isOn: bindings.unread)
                children
            }.padding(10)
        }
    }
}

enum InboxIndex {
    static func search(_ query: InboxIndexQuery) async throws -> [String] {
        guard query.text.count <= 40 else {
            throw NativeServiceFailure("tooLong", "Use 40 characters or fewer.")
        }
        let mail = [("Harbor plan", true), ("Studio visit", true), ("Harbor notes", false)]
        var subjects: [String] = []
        for (title, unread) in mail {
            try Task.checkCancellation()
            if query.unread && !unread { continue }
            if query.text.isEmpty || title.localizedCaseInsensitiveContains(query.text) {
                subjects.append(title)
            }
        }
        return subjects
    }
}`}</Snippet>
      <p>The main actor owns the <GuideLink id="module-appkit">retained search field</GuideLink>. <code>update</code> changes only its placeholder, so a refresh of the results won’t move the cursor. <code>dismantle</code> disconnects its delegate. SwiftUI emits the filter event through <code>bindings.unread</code> automatically.</p>
      <p>The <GuideLink id="module-services">search service</GuideLink> has no view. The host decodes requests and encodes replies off the main actor. Keep AppKit calls on <code>@MainActor</code> and isolate shared mutable indexes in a Swift actor. Swift tasks cancel cooperatively, so call <code>Task.checkCancellation()</code> inside longer loops. See the <GuideLink id="api-swift">Swift contracts</GuideLink>.</p>

      <h2 id="extensions-bindings">Accept edits and cancel old searches</h2>
      <p>Generate the TypeScript file next to the app manifest. The second command checks it without writing anything. Both should report <code>BadgeControls</code>.</p>
      <Snippet>{`bun run modules BadgeLab
bun run modules --check BadgeLab`}</Snippet>
      <p>Import the generated classes in the development entry. Use <code>requiredNative</code> to check both views and the service before opening the window. <code>requiredViews</code> alone would skip the service.</p>
      <Snippet file="App.ts">{`import { column, onHotDispose } from "@foreign-views/appkit";
import { NativeServiceError } from "@foreign-views/core";
import { Text } from "@foreign-views/swiftui";
import { BadgeView, InboxIndex, InboxSearchView, requiredNative }
  from "./foreign-views.generated";

export const windowOptions = {
  title: "BadgeLab", width: 440, height: 260, requires: requiredNative,
};

export default function App() {
  let text = "";
  let unread = false;
  let pending: AbortController | undefined;
  const result = new Text("Searching…");

  async function search() {
    pending?.abort();
    const request = pending = new AbortController();
    try {
      const subjects = await InboxIndex.search({ text, unread }, {
        signal: request.signal, timeoutMs: 3000,
      });
      if (!request.signal.aborted) result.setText(subjects.join(" · ") || "No results");
    } catch (error) {
      if (request.signal.aborted) return;
      result.setText(error instanceof NativeServiceError ? error.message : "Search failed");
    }
  }

  const field = new InboxSearchView({
    hint: "Search subjects", layout: { width: 320 },
    onQuery(value) { text = value; void search(); },
  });
  const badge = new BadgeView({
    title: "Inbox", unread,
    onFilter(value) {
      unread = value;
      badge.set({ unread });
      void search();
    },
  }, [result]);

  onHotDispose(() => pending?.abort());
  void search();
  return column([field, badge], { padding: 38, spacing: 12, align: "center" });
}`}</Snippet>
      <p>Call <code>badge.set</code> before starting the request so the <GuideLink id="module-bindings">binding</GuideLink> accepts the new switch value immediately. Either typing or toggling starts a search, so both paths cancel the same pending request. Checking <code>request.signal.aborted</code> protects against a reply already queued when the next search began. <code>onHotDispose</code> cancels the previous builder’s work during development.</p>
      <p>For a standalone app, give the builder to <code>runApp</code> in the package entry.</p>
      <Snippet file="main.ts">{`import { runApp } from "@foreign-views/appkit";
import App, { windowOptions } from "./App";

runApp(windowOptions, App);`}</Snippet>

      <h2 id="extensions-test">Check the result</h2>
      <p>For an interactive check, run <code>bun run dev BadgeLab</code> from the checkout root. It compiles the linked host and opens one window. Close the window when you finish.</p>
      <ol>
        <li>Start with all three subjects. Type <strong>harbor</strong>. You should see <strong>Harbor plan · Harbor notes</strong>.</li>
        <li>Turn on <strong>Unread only</strong>. Only <strong>Harbor plan</strong> remains. Clear the field and <strong>Studio visit</strong> returns.</li>
        <li>Paste a query longer than 40 characters. Swift returns <code>tooLong</code> and the label shows the correction. Shorten the query to search again.</li>
      </ol>
      <p>For a working app that searches documents, follow <GuideLink id="hybrid-folio">Folio’s PDF search</GuideLink>. Its <GuideLink id="folio">demo</GuideLink> keeps the file and index in Swift while you type.</p>
      <p>For an offscreen check, the SDK’s <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/native/modules.ts">module fixtures</a> exercise binding corrections, service cancellation, timeouts and a missing host capability in separate test apps. The next command builds your own signed app at <code>.build/apps/BadgeLab.app</code> without opening it.</p>
      <Snippet>{`bun run check modules
bun run build --project apps/BadgeLab`}</Snippet>

      <h2 id="extensions-errors">Fix a mismatched host</h2>
      <p><code>Stale generated bindings</code> means the declarations and generated files differ. Run <code>bun run modules BadgeLab</code> and restart the development command. After a Swift-only edit, restarting is enough.</p>
      <p><code>Missing or incompatible native component inbox.search@1</code> means the host lacks a matching search field. Running <code>main.ts</code> directly can load the stock host. Confirm the app lists <code>./native</code> and use <code>bun run dev BadgeLab</code> to compile and load the linked host.</p>
      <p>If both views match but you see <code>Missing or incompatible native service inbox.index@1</code>, compare the service’s record and method declarations, regenerate and <GuideLink id="module-build">rebuild the host</GuideLink>. In a Swift-owned app, check the <GuideLink id="embedded-modules">registration closure</GuideLink> too. See <GuideLink id="troubleshooting">troubleshooting</GuideLink> for other startup failures.</p>
    </article>
  );
}
