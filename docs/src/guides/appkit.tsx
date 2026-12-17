import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function AppKit() {
  return (
    <article id="appkit">
      <h1>TypeScript with AppKit</h1>
      <p>Create a native control once, then update it through its TypeScript object. <GuideLink id="api-packages-appkit"><code>@foreign-views/appkit</code></GuideLink> exposes AppKit controls, layout helpers and window management without JSX or app-specific Swift.</p>

      <h2 id="counter-appkit">Update a label from a button</h2>
      <p>The <GuideLink id="starter-appkit">AppKit starter</GuideLink> builds its views in <code>src/App.ts</code>. To try the standalone files on this page, save each one at the root of the <GuideLink id="setup">SDK checkout</GuideLink> (<code>foreign-views/</code>) and run its command there.</p>
      <Snippet file="AppKitCounter.ts">{`import {
  column, createHotState, NSButton, NSTextField,
} from "@foreign-views/appkit";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const count = createHotState("count", 0);
  const label = new NSTextField({
    text: String(count.value), size: 40, weight: "bold",
  });
  const add = new NSButton({
    title: "Add one",
    onPress() { label.stringValue = String(++count.value); },
  });
  return column([label, add], {
    align: "center", spacing: 18, padding: 48,
  });
}`}</Snippet>
      <Snippet>{`bun run dev AppKitCounter.ts`}</Snippet>
      <p>The <code>.ts</code> extension selects the plain TypeScript runner. It reads <GuideLink id="window-options"><code>windowOptions</code></GuideLink> at launch and calls the default export to build the view. The returned column is an <GuideLink id="api-appkit-ns-stack-view"><code>NSStackView</code></GuideLink>. For direct control of the window, see <GuideLink id="api-packages-appkit--NSWindow"><code>NSWindow</code></GuideLink>.</p>
      <p>Click <strong>Add one</strong>. The button’s <GuideLink id="api-appkit-ns-button--onPress"><code>onPress</code></GuideLink> handler runs on the Bun worker. Assigning <GuideLink id="api-appkit-ns-text-field--stringValue"><code>label.stringValue</code></GuideLink> updates the existing native label to <strong>1</strong> on the main thread. The builder runs once per load.</p>

      <h2 id="view-lifetime">Keep references local to the view</h2>
      <p>Construct the label and its button in the same builder. Each new button then refers to the current label, even after <GuideLink id="refresh">Fast Refresh</GuideLink> replaces the contents of the window.</p>
      <ul>
        <li>Create <GuideLink id="api-appkit">controls</GuideLink> with <code>new</code>. TypeScript holds the values until the tree mounts and Swift creates the native objects.</li>
        <li>Call <code>view.set(patch)</code> to update individual properties. Writes in one input batch share a commit. Group other synchronous changes with <GuideLink id="api-packages-appkit--batch"><code>batch</code></GuideLink>.</li>
        <li>Reorder existing children with <GuideLink id="api-appkit-ns-stack-view--setChildren"><code>setChildren</code></GuideLink> to preserve their handles. Removing a subtree detaches its handlers. Reattaching it creates fresh native instances.</li>
        <li>Arrange views in a <code>row</code>, <code>column</code> or resizable <GuideLink id="api-appkit-ns-split-view"><code>NSSplitView</code></GuideLink>. Use points for fixed dimensions and <code>{`layout: { grow: true }`}</code> to fill spare space.</li>
      </ul>
      <p>To restore data across edits, call <GuideLink id="api-packages-appkit--createHotState"><code>createHotState</code></GuideLink> in the builder, as in the <GuideLink id="draft-appkit">draft editor</GuideLink>. Use a stable key and store values that can be cloned. Register cleanup for timers and subscriptions with <GuideLink id="api-packages-appkit--onHotDispose"><code>onHotDispose</code></GuideLink> during construction. If an edit fails, the last working view stays active.</p>

      <h2 id="application-menu">Focus a search field from the menu bar</h2>
      <p>Give the outermost view a <code>menuBar</code> to put commands in macOS’s menu bar. Keep one stable ID per action. Use <code>checked</code>, <code>disabled</code>, nested <code>items</code> and <code>"separator"</code> to describe each menu.</p>
      <p>In <code>Search.ts</code>, the Find command captures the field and calls <GuideLink id="api-appkit-ns-search-field--focus"><code>focus()</code></GuideLink> directly.</p>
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
      <h2 id="segments">Change the options in a segmented control</h2>
      <p>For an <GuideLink id="api-appkit-ns-segmented-control"><code>NSSegmentedControl</code></GuideLink> named <code>picker</code>, set the labels and selected index together. To offer Week and Month with Month selected, call <code>{`picker.set({ labels: ["Week", "Month"], selected: 1 })`}</code>. The index starts at zero. Changing the labels advances the control’s revision so a delayed click cannot select the wrong item.</p>
      <h3 id="segments-jsx">Use the control in JSX</h3>
      <p>Import <code>segments</code> from <code>@foreign-views/appkit</code> and wrap it with <code>nativeComponent</code> from <GuideLink id="api-packages-react--nativeComponent"><code>@foreign-views/react</code></GuideLink> or <GuideLink id="api-packages-solid--nativeComponent"><code>@foreign-views/solid</code></GuideLink>. Supply a positive <code>revision</code> and increment it when you change the labels or reorder them. Selection alone keeps the current revision. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/appkit.md#change-a-segmented-control">the AppKit example</a>.</p>
      <p>AppKit also supplies <GuideLink id="toolkit-imports">ready-made JSX components</GuideLink> such as <code>Toolbar</code> and <code>Sidebar</code>. Import them directly from <code>@foreign-views/appkit/react</code> or <code>@foreign-views/appkit/solid</code>.</p>

      <h2 id="native-table">Filter a table and edit a row</h2>
      <p>Use an <GuideLink id="api-appkit-ns-table-view"><code>NSTableView</code></GuideLink> to filter by sender. In <code>Inbox.ts</code>, the selected row’s ID tells the button which message to mark as read.</p>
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
      <p>See how <GuideLink id="mail">Mail</GuideLink> keeps the selected message when switching list implementations, or try a larger dataset in <GuideLink id="logbook">Logbook</GuideLink>.</p>

      <h2 id="native-pages">Load table rows on demand</h2>
      <p>Open a million-row table at its last line. <GuideLink id="api-appkit-paged-table-view"><code>PagedTableView</code></GuideLink> asks for small batches of rows as they come into view.</p>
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
      <h2 id="text-edits">Protect text selection during edits</h2>
      <p><GuideLink id="api-appkit-ns-search-field"><code>NSSearchField</code></GuideLink> and <GuideLink id="api-appkit-ns-text-view"><code>NSTextView</code></GuideLink> keep input method composition and selection on the Mac. The worker receives <GuideLink id="api-appkit-ns-text-view--onChange"><code>onChange(value, edit)</code></GuideLink> after a committed change. If more typing arrives before a reply, the control ignores that older revision.</p>
      <p>After asynchronous work, check <code>edit.isCurrent()</code> before applying results. A later edit, explicit reset or unmount makes the result stale. Ordinary updates preserve the selection and keep it on whole characters. For a deliberate reset, call <GuideLink id="api-appkit-ns-search-field--replace"><code>field.replace("")</code></GuideLink> or change the integer <code>reset</code> prop with the new value in JSX.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/appkit.md">AppKit guide</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/appkit/src/controls.ts">Control types</a> · <GuideLink id="native-metrics">Table measurements</GuideLink></p>
    </article>
  );
}
