import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function AppKit() {
  return (
    <article id="appkit">
      <h1>AppKit in TypeScript</h1>
      <p>Use <code>@foreign-views/appkit</code> to create a window, arrange native controls and keep references to the views you want to update. No JSX or app-specific Swift file is required.</p>
      <p>For your own app, create the <GuideLink id="starter-appkit">AppKit starter</GuideLink>. Run <code>bun run dev</code> from <code>MyCounter/</code> to open its window. <GuideLink id="edit-counter">Change the button and check its test</GuideLink>, then <GuideLink id="bundle-counter">build a signed copy</GuideLink>.</p>
      <p>To try the standalone files below, <GuideLink id="setup">set up the checkout</GuideLink> and save each file in <code>foreign-views/</code>. Run its command there. The <code>.ts</code> extension selects the plain TypeScript runner. It opens a window using <code>windowOptions</code> and calls the default export to build the view.</p>

      <h2 id="view-lifetime">Own a view</h2>
      <p>In the <GuideLink id="counter-appkit">AppKit counter</GuideLink>, the builder runs once when the window opens. It returns a column backed by an <GuideLink id="api-appkit-ns-stack-view"><code>NSStackView</code></GuideLink>. Clicking the button runs <code>onPress</code> on the Bun worker. Assigning <code>label.stringValue</code> sends the changed configuration to the existing <code>NSTextField</code> on the main thread.</p>
      <dl>
        <dt>Construction</dt><dd>Create controls with <code>new</code>. The worker holds typed values. Native objects are created when the tree mounts.</dd>
        <dt>Updates</dt><dd>Use <code>view.set(patch)</code> for partial updates. Writes in one input batch share a commit. Wrap other synchronous edits in <code>batch</code> to group them.</dd>
        <dt>Identity</dt><dd>Reordering the same children with <code>setChildren</code> preserves their handles. Removing a subtree detaches its handlers. Attaching it again creates fresh native instances.</dd>
        <dt>Layout</dt><dd>Use <code>row</code>, <code>column</code> and <code>NSSplitView</code>. Set <code>{`layout: { grow: true }`}</code> on flexible views. Dimensions use points. Drag a split divider to resize either pane.</dd>
      </dl>
      <p>Try <GuideLink id="draft-appkit">the editor</GuideLink> to preserve typed text across a development reload. The window stays open while the builder replaces its contents.</p>

      <h2 id="application-menu">Application menus</h2>
      <p>Give the outermost view a <code>menuBar</code> to put commands in macOS’s menu bar. Keep one stable ID per action. Use <code>checked</code>, <code>disabled</code>, nested <code>items</code> and <code>"separator"</code> to describe each menu.</p>
      <p>Save <code>Search.ts</code> in the checkout root. Run it there to open a search field with a View menu.</p>
      <Snippet file="Search.ts">{`import { column, NSSearchField } from "@foreign-views/appkit";

export const windowOptions = { title: "Search", width: 380, height: 200 };

export default function App() {
  const search = new NSSearchField({ placeholder: "Filter entries" });
  return column([search], {
    padding: 54,
    menuBar: [{ title: "View", items: [
      { id: "find", title: "Find", shortcut: "f", onPress: () => search.focus() },
      { id: "clear", title: "Clear", onPress: () => search.replace("") },
    ] }],
  });
}`}</Snippet>
      <Snippet>{`bun run dev Search.ts`}</Snippet>
      <p>Press <kbd>⌘ F</kbd> or choose <strong>View → Find</strong> to focus the field. Type a word, then choose <strong>View → Clear</strong>. The text disappears. A shortcut always includes Command. Use <code>shift+s</code> for ⇧⌘S. System editing commands follow the first responder.</p>
      <p>React and Solid accept the same property on their root view. Try the checked <strong>View → Filter by Level</strong> submenu in <GuideLink id="logbook">Logbook</GuideLink>.</p>
      <h2 id="segments">NSSegmentedControl</h2>
      <p>Create the control with an array of labels using <code>{`const control = new NSSegmentedControl({ labels: ["Day", "Week"] })`}</code>. To change the options, call <code>{`control.set({ labels: ["Week", "Month"], selected: 1 })`}</code>. The same native object receives the update. Replacing the labels increments a revision so a delayed click cannot select the wrong item.</p>
      <p>For JSX, wrap <code>segments</code> with <code>nativeComponent</code>. Supply a positive <code>revision</code> and increment it when you change the labels or reorder them. Selection alone keeps the current revision. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/appkit.md#change-a-segmented-control">the AppKit example</a>.</p>
      <h2 id="native-table">NSTableView</h2>
      <p>Save <code>Inbox.ts</code> in the checkout root. Run it there to open a searchable table with two unread messages.</p>
      <Snippet file="Inbox.ts">{`import {
  batch, column, NSButton, NSSearchField, NSTableView, NSTextField,
} from "@foreign-views/appkit";

export const windowOptions = {
  title: "Inbox", width: 440, height: 320,
};

export default function Inbox() {
  const people = new Map([["m1", "Nina"], ["m2", "Max"]]);
  const status = new NSTextField({ text: "Select a message" });
  let key = "";
  const table = new NSTableView({
    columns: [
      { title: "Sender", width: 180 },
      { title: "Status", width: 140 },
    ],
    rows: [...people].map(([id, name]) => ({
      id, cells: [name, "Unread"],
    })),
    layout: { grow: true },
    onSelect(id) {
      key = id;
      status.stringValue = people.get(id) ?? "Select a message";
    },
  });
  const search = new NSSearchField({
    placeholder: "Search messages",
    onChange(query) { table.set({ query }); },
  });
  const read = new NSButton({
    title: "Mark read",
    onPress() {
      const sender = people.get(key);
      if (!sender) return;
      batch(() => {
        table.updateRows([{ id: key, cells: [sender, "Read"] }]);
        status.stringValue = sender + " · Read";
      });
    },
  });
  return column([search, table, status, read], { spacing: 8, padding: 34 });
}`}</Snippet>
      <Snippet>{`bun run dev Inbox.ts`}</Snippet>
      <p>Search for <strong>Nina</strong>. Click her row and press <strong>Mark read</strong>. The label changes to <strong>Nina · Read</strong>. Clear the search and use the arrow keys. Max’s message stays unread because each update targets a stable row ID.</p>
      <p>A binary snapshot supplies the native data source. Scrolling, cell reuse and keyboard navigation all stay in AppKit. Use <GuideLink id="api-appkit-ns-table-view--query"><code>query</code></GuideLink> for native search, <code>reveal(key)</code> to scroll to a match, <GuideLink id="api-appkit-ns-table-view--updateRows"><code>updateRows</code></GuideLink> for edits and <GuideLink id="api-appkit-ns-table-view--replaceRows"><code>replaceRows</code></GuideLink> for a new set or order. Keys must be unique, stable NFC strings.</p>
      <p>In JSX use <code>nativeComponent(table)</code> and the same AppKit data format. From the checkout root, run the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/appkit/tests/adapters.test.tsx">three-renderer test</a> without a window. It compares the updates sent to AppKit and checks that a late selection from an older revision is ignored.</p>
      <Snippet>{`bun test ./packages/appkit/tests/adapters.test.tsx`}</Snippet>
      <p>See how <GuideLink id="mail-guide">Mail</GuideLink> keeps the selected message when switching list implementations, or try a larger dataset in <GuideLink id="logbook">Logbook</GuideLink>.</p>

      <h2 id="native-pages">Paging on demand</h2>
      <p>Start a table on its last line without creating a million JavaScript objects. Save <code>Pages.ts</code> in the checkout root and run it there.</p>
      <Snippet file="Pages.ts">{`import { PagedRows, PagedTableView } from "@foreign-views/appkit";

export const windowOptions = { title: "Pages", width: 480, height: 370 };

export default function App() {
  const rows = new PagedRows({
    columns: [{ title: "Entry", width: 420 }],
    total: 1_000_000, pageSize: 256,
    read({ start, count }) {
      return Array.from({ length: count }, (_, i) => ({
        id: String(start + i), cells: ["Entry " + (start + i + 1)],
      }));
    },
  });
  return new PagedTableView(rows, { targetRow: 999_999 });
}`}</Snippet>
      <Snippet>{`bun run dev Pages.ts`}</Snippet>
      <p>The window scrolls to <strong>Entry 1000000</strong>. Drag the scroll thumb toward the middle. The <GuideLink id="api-appkit-paged-table-view--PageOptions--read"><code>read</code></GuideLink> callback creates rows near the new position.</p>
      <p>AppKit reuses cells. It requests missing pages for the viewport, followed by one neighbor on each side. Return exactly <code>count</code> rows, in order, with stable IDs. For network or file reads, pass the request’s <code>signal</code> through to your loader. Calling <code>rows.reload()</code> cancels old work. Use <code>table.retry()</code> to retry failed pages.</p>
      <p>Try <strong>File → Browse Million-Row Sample</strong> in <GuideLink id="logbook">Logbook</GuideLink>. The original mode keeps the full set locally for fast filtering. The <a href="https://github.com/851-labs/foreign-views/blob/main/docs/appkit.md#paging-on-demand">paging benchmark</a> compares the same four columns in both.</p>
      <h2 id="text-edits">Text edits &amp; selection</h2>
      <p><code>NSSearchField</code> and <code>NSTextView</code> keep input method composition and selection on the Mac. The worker receives <GuideLink id="api-appkit-ns-text-view--onChange"><code>onChange(value, edit)</code></GuideLink> after a committed change. If more typing arrives before a reply, the control ignores that older revision.</p>
      <p>After asynchronous work, check <code>edit.isCurrent()</code> before applying results. A later edit, explicit reset or unmount makes the result stale. Use <code>field.replace("")</code> for a deliberate reset, or change the integer <code>reset</code> prop in JSX.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/appkit.md">AppKit guide</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/appkit/src/controls.ts">Control types</a> · <GuideLink id="native-metrics">Table measurements</GuideLink></p>
    </article>
  );
}
