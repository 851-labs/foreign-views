# Build an AppKit window in TypeScript

[Logbook](../apps/logbook/App.ts) is a working example. Every control in its window is an AppKit object. There is no JSX dependency, SwiftUI root, WebView or app-specific Swift file.

![Logbook with 100,000 sample records and a selected error](media/logbook-window.jpg)

Run `bun run dev logbook` for a development window or `bun run logbook` to build and launch a standalone app. The development runner accepts a plain TypeScript module exporting `windowOptions` and a default function that builds a view. Restart that runner after edits. React and Solid have separate hot-reload paths.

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

Use unique, stable string keys. A snapshot has a row count, a column count and a key followed by each row’s cell strings. Counts and UTF-8 byte lengths are little-endian unsigned 32-bit values. The snapshot limit is 60 MiB, 1,000,000 rows and 64 columns. The whole bridge packet must fit in 64 MiB.

The native data source owns the decoded snapshot and a lowercase search index. It supplies cells synchronously, reuses views and handles keyboard navigation. Search scans that index locally. Exact filters use `filterColumn` and `filterValue`. `onSelect` returns the current key or an empty string for no selection. `selectFirst` picks the first match if the previous key is missing. A deliberate `reveal` scrolls even when the key is unchanged. `replaceRows` swaps the entire dataset and advances the revision, so events from an earlier dataset are ignored.

AppKit reuses rows by default. Pass `reuse: false` for comparison. The [recycling experiment](recycling.md) checks visible cells, keyboard input, accessibility values and stale events in both modes. Reordering follows the selected key when it was visible and respects a user who has already scrolled away.

The memory cost of the snapshot, decoded strings and index scales with the data. The mounted view tree does not. [Tests](../apps/logbook/tests/App.test.ts) load 100,000 records and check that filtering and selection leave the binary dataset alone.

## Try Logbook with a file

Use **Open** or ⌘O to choose UTF-8 text or JSON Lines. Recognized keys include `time`, `level`, `service` and `message`. The reader shows the original line or formatted JSON. Search across columns, filter by severity and press Return in search to give the table keyboard focus. Use the arrow keys to move through results. **Sample** restores the generated log.

The app reads a local snapshot of up to 12 MiB, 100,000 nonempty lines and 32,768 UTF-16 code units per line. A failed read keeps the previous log. It never follows new writes or uploads the data. Use synthetic logs when sharing snapshots.
