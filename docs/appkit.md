# Build an AppKit window in TypeScript

[Logbook](../apps/logbook/App.ts) is a working example. Every control in its window is an AppKit object. There is no JSX dependency, SwiftUI root, WebView or app-specific Swift file.

![Logbook with 100,000 sample records and a selected error](media/logbook-window.jpg)

Run `bun run dev logbook` for a development window or `bun run logbook` to build and launch a standalone app. The development runner accepts a plain TypeScript module exporting `windowOptions` and a default function that builds a view. Edit the builder or an imported module and save. The window stays open while its contents remount. Use [versioned state](session.md#plain-typescript-and-appkit) to keep particular values through an edit.

## A complete counter

Save this as `counter.ts` in the checkout. Run `swift build --package-path native` once and then `bun counter.ts`.

```ts
import { column, NSButton, NSTextField, runApp } from "@foreign-views/appkit";

runApp({ title: "Counter", width: 320, height: 180 }, () => {
  let value = 0;
  const display = new NSTextField({ text: "0", size: 32, weight: "bold" });
  const add = new NSButton({
    title: "Add one",
    onPress() { display.stringValue = String(++value); },
  });
  return column([display, add], { padding: 36, spacing: 12, align: "center" });
});
```

`runApp` gives AppKit the process main thread. A Bun worker runs the builder once and sets an `NSWindow`’s `contentView`. For explicit ownership, use `launch(() => { ... })`, create the window inside that callback, set its `contentView` and call `close()` to quit. The SDK currently supports one window per process. The window uses the full content area, so leave space for the traffic lights.

## Lifetime and layout

- A TypeScript view owns its children. Call `setChildren([...])` to reorder a stack. Moving a child inside that stack keeps its handle. Detaching a subtree invalidates its handles, including queued callbacks. Attaching it again creates new native instances.
- Use `view.set({ ... })` for a partial update. Changes to handlers stay on the worker. Synchronous writes in an input batch share a commit. Use `batch(() => { ... })` to explicitly group other writes. The native side checks the entire packet before updating live objects.
- `row` and `column` use NSStackView. The long axis follows the arranged subviews’ intrinsic sizes, spacing, and hugging priorities. The cross axis defaults to center in rows and fill in columns. Sizes are in points. Set `layout: { grow: true }` on the flexible view, or add an `NSSpacer`. An `NSSplitView` lets the user drag the divider. Its `position` is the initial distance to the first divider.
- [Controls](../packages/appkit/controls.ts) include labels, symbols, buttons, a segmented control, search, a plain text editor, and a file picker. `OpenFileButton` opens a sheet only on user action. Bun code can read files with the permissions of the current process.

## Application menus

Put `menuBar` on the single outermost view. It owns the commands until it is replaced or the property is removed. Save this example as `Search.ts` and run `bun run dev Search.ts`.

```ts
import { column, NSSearchField } from "@foreign-views/appkit";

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
}
```

A command needs a unique, stable `id`, a title and an `onPress` function. A submenu has a title and more items. Use `"separator"` between groups. Set `disabled` or `checked` from your state. A plain TypeScript app can call `root.set({ menuBar: next })`. React and Solid can render `<VStack menuBar={menus}>`. Use `MenuBar` from your adapter for the TypeScript type.

A shortcut always includes Command. Use a lowercase letter, digit or one of `,./=[]-`. Prefix it with `shift+`, `option+` or `control+` as needed. The SDK reserves Edit, Window and their standard shortcuts, including ⌘Q for Quit. TypeScript and Swift reject duplicate commands, reserved keys, more than 16 top-level menus, over 256 total items, more than five submenu levels or an encoded bar over 128 KiB.

[AppKit](../native/Sources/ForeignViewsNative/ApplicationMenus.swift) owns the menu items and validates enabled state locally. System editing items have no explicit target, so the responder chain handles them. A changed callback with the same command definition sends no packet. Changes to titles, keys, enabled state or checkmarks update the bar and invalidate actions waiting on the earlier version. The [worker](../packages/core/menu.ts) keeps handlers private until the native update succeeds.

Try **View → Filter by Level** in [Logbook](../apps/logbook/App.ts). ⌘0 clears the filter. ⌘1 through ⌘4 choose a level. ⌘F focuses search and ⌘L focuses the table. The menu and segmented control share one action. File → Open Log calls `OpenFileButton.choose()` to present the same sheet as its toolbar button.

## Native text edits

`NSSearchField` and editable `NSTextView` keep typing, selection and input method composition in AppKit. Every committed change has a revision. A write carries the latest revision delivered to that control on the worker. An older reply cannot overwrite keystrokes still on their way to the worker. React and Solid use the same protocol through `nativeComponent(search)` and `nativeComponent(editor)`.

```ts
import { NSSearchField, NSTextField } from "@foreign-views/appkit";

const result = new NSTextField({ text: "" });
const files = ["Build log", "Crash log", "Release notes"];
const query = new NSSearchField({
  placeholder: "Filter files",
  async onChange(value, edit) {
    query.set({ value });
    const matches = await Promise.resolve(files.filter(name => name.includes(value)));
    if (edit.isCurrent()) result.stringValue = matches.join(", ");
  },
});
```

Check `edit.isCurrent()` after awaiting other work. It becomes false when the worker receives a newer edit, you explicitly reset the value, or the view detaches. Each new mount has its own sequence. Use `query.replace("")` or `editor.replace(text)` to deliberately reset a field even if the last value sent from TypeScript was identical. In JSX change the integer `reset` prop along with the value. A reset still respects an active composition and newer typing. Ordinary updates preserve the selection and clamp it to complete characters.

## Keep scrolling local

```ts
import { NSTableView } from "@foreign-views/appkit";

const table = new NSTableView({
  columns: [{ title: "Name", width: 240 }],
  rows: [{ id: "42", cells: ["Render pass"] }],
  onSelect(id) { console.log(id); },
});
table.set({ query: "pass" });
table.reveal("42");
```

Use unique, stable string keys in Unicode NFC form. A snapshot has a row count, a column count and a key followed by each row’s cell strings. Counts and UTF-8 byte lengths are little-endian unsigned 32-bit values. The snapshot limit is 60 MiB, 1,000,000 rows and 64 columns. The whole bridge packet must fit in 64 MiB.

The native data source owns the decoded snapshot and a lowercase search index. It supplies cells synchronously, reuses views and handles keyboard navigation. Search scans that index locally. Exact filters use `filterColumn` and `filterValue`. `onSelect` returns the current key or an empty string for no selection. `selectFirst` picks the first match if the previous key is missing. A deliberate `reveal` scrolls even when the key is unchanged. `replaceRows` swaps the entire dataset and advances the revision, so events from an earlier dataset are ignored.

AppKit reuses rows by default. Pass `reuse: false` for comparison. The [recycling experiment](recycling.md) checks visible cells, keyboard input, accessibility values and stale events in both modes. Reordering follows the selected key when it was visible and respects a user who has already scrolled away.

The memory cost of the snapshot, decoded strings and index scales with the data. The mounted view tree does not. [Tests](../apps/logbook/tests/App.test.ts) load 100,000 records and check that filtering and selection leave the binary dataset alone.

## Edit by key

```ts
import { batch, NSTableView } from "@foreign-views/appkit";

const inbox = new NSTableView({
  columns: [{ title: "Sender", width: 180 }, { title: "Status", width: 100 }],
  rows: [{ id: "m1", cells: ["Nina", "Unread"] }],
});
function markRead() {
  batch(() => {
    inbox.updateRows([{ id: "m1", cells: ["Nina", "Read"] }]);
    inbox.reveal("m1");
  });
}
```

Each edit replaces all cells of an existing row. Send a group as one array. An invalid key, a duplicate within the array or a wrong column count rejects the entire group. Unchanged rows produce no packet. Use `replaceRows` to insert, remove or reorder records.

The [TypeScript table](../packages/appkit/table.ts) combines pending edits by key against the last revision accepted by Swift. It keeps an index of offsets into the original bytes and the latest edit for each modified record. Reattachment or replacing and editing in one batch creates a full snapshot. For low-level React or Solid code managing its own revisions, mount with `packRows` and pair `packRowEdits(rows, columnCount, acceptedRevision)` with a higher `revision`. Wait for acceptance before advancing the base. A fresh mount always requires a full snapshot. See the [three-way test](../packages/appkit/tests/adapters.test.tsx).

The `appkit.table@2` binary format sets the high bit on the row count for edits. After the column count comes the base revision in little-endian binary64, then ordinary keyed rows. A stale base fails before mutation. The [Swift data source](../native/Sources/ForeignViewsNative/AppKitRecords.swift) shares lookup tables and copies changed pages of 256 strings. It recomputes search text only for changed rows. A change in filter membership rebuilds the visible index. Otherwise the table reloads just the changed rows.

Run `bun run bench:edits`. The [worker](../benchmarks/edits.ts) encodes a change to the sixth Logbook row and the [native fixture](../benchmarks/edits.swift) replays those bytes into AppKit. It checks rollback after a malformed packet, text, selection, focus and the adjacent cell’s identity. These are separate measurements. Worker time includes copying the packet into the test sink. Native application includes validation and table invalidation. Layout ends at display submission. Queueing, FFI and compositor latency are excluded.

| Logbook rows | Mount bytes | Largest edit | Worker median / p95 (µs) | Native apply (µs) | Layout (µs) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 7,054 | 291 | 6 / 26 | 78 / 154 | 134 / 218 |
| 10,000 | 696,555 | 291 | 4 / 7 | 82 / 171 | 140 / 240 |
| 100,000 | 7,062,863 | 291 | 3 / 6 | 90 / 163 | 138 / 224 |

One Apple M4 Max, macOS 27.2.1, Bun 1.4.5, 16 warmups and 128 samples per size. See `.build/bench/edits.json` after running. A stable packet size does not imply constant memory usage.

## Try Logbook with a file

Use **Open** or ⌘O to choose UTF-8 text or JSON Lines. Recognized keys include `time`, `level`, `service` and `message`. The reader shows the original line or formatted JSON. Search across columns, filter by severity and press Return in search to give the table keyboard focus. Use the arrow keys to move through results. **Sample** restores the generated log.

The app reads a local snapshot of up to 12 MiB, 100,000 nonempty lines and 32,768 UTF-16 code units per line. A failed read keeps the previous log. It never follows new writes or uploads the data. Use synthetic logs when sharing snapshots.
