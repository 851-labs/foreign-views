import type { Notes } from "../notes";

// Both the TypeScript constructor and the native descriptor share the control's examples.
const controls = {
  button: { id: "api-appkit-ns-button", title: "Use NSButton" },
  divider: { id: "api-appkit-ns-divider", title: "Use NSDivider" },
  editor: { id: "api-appkit-ns-text-view", title: "Use NSTextView" },
  label: { id: "api-appkit-ns-text-field", title: "Use NSTextField" },
  openButton: { id: "api-appkit-open-file-button", title: "Use OpenFileButton" },
  pagedTable: { id: "api-appkit-paged-table-view", title: "Use PagedTableView" },
  search: { id: "api-appkit-ns-search-field", title: "Use NSSearchField" },
  segments: { id: "api-appkit-ns-segmented-control", title: "Use NSSegmentedControl" },
  spacer: { id: "api-appkit-ns-spacer", title: "Use NSSpacer" },
  split: { id: "api-appkit-ns-split-view", title: "Use NSSplitView" },
  stack: { id: "api-appkit-ns-stack-view", title: "Use NSStackView" },
  summaryList: { id: "api-appkit-summary-list-view", title: "Use SummaryListView" },
  symbol: { id: "api-appkit-ns-image-view", title: "Use NSImageView" },
  table: { id: "api-appkit-ns-table-view", title: "Use NSTableView" },
};

const navigation = { title: "Build the same window three ways", source: "packages/core/tests/navigation.test.tsx#L39-L44" };

export const appkit: Notes = {
  "appkit.runApp": {
    summary: "Start a standalone window from a function that builds its content once. Pass the function itself so Bun can call it on the worker.",
    details: ["`runApp` handles `launch` and assigns the returned view to a new `NSWindow`. Keep startup work inside the builder because Bun loads the entry on both threads."],
    examples: [{ language: "ts", code: `import { runApp, NSTextField } from "@foreign-views/appkit";

runApp({ title: "Library", width: 480, height: 320 }, () =>
  new NSTextField({ text: "No books yet" }));`,
      note: "Use this as the standalone entry. Running it with a native host opens a Library window on macOS." }],
    links: [{ title: "NSWindow", id: "api-packages-appkit--NSWindow" }, { title: "Start Logbook", source: "apps/logbook/src/main.ts#L4" }],
  },
  "appkit.NSWindow": {
    summary: "Own the process’s single window inside `launch`. Assign a root view to `contentView` to render it, then call `close()` to quit the app.",
    details: ["The host defaults to `appkit`. Assigning a new root replaces the content of the existing window. Keep a reference to a control when you only need to update its properties."],
    examples: [{ language: "ts", code: `import { launch, NSButton, NSWindow } from "@foreign-views/appkit";

launch(() => {
  const win = new NSWindow({ title: "Review", width: 400, height: 240 });
  win.contentView = new NSButton({ title: "Done", onPress: () => win.close() });
  return win;
});`,
      note: "This standalone entry opens a macOS window. Press Done to close it and quit the process." }],
    terms: ["window options", "window lifecycle", "contentView"],
    links: [{ title: "Windows & toolbars", id: "windows" }, { title: "TypeScript with AppKit", id: "appkit" },
      { title: "Create and close a window", source: "benchmarks/embedded/main.ts#L5-L15" }],
  },

  "appkit.NSStackView": {
    summary: "Arrange an array of views horizontally by default. Use `setChildren` to reorder existing controls while keeping their mounted handles.",
    details: ["A view can belong to one parent at a time. Remove the child from its old parent before moving it to a different stack."],
    links: [controls.stack, { title: "Check child ownership and reordering", source: "packages/appkit/tests/views.test.ts#L44-L71" }],
  },
  "appkit.StackOptions": {
    summary: "Set gaps with `spacing` and outer insets with `padding`, in points. Override padding on either axis with `horizontalInset` or `verticalInset`.",
    details: ["`align` positions children across the stack. A row centers them vertically by default. A column fills its available width. Use `layout` for the stack’s own size in its parent."],
    links: [controls.stack, { title: "Compare toolbar and inspector spacing", source: "apps/logbook/src/App.ts#L154-L169" }],
  },
  "appkit.row": {
    summary: "Return a horizontal `NSStackView`. Insert an `NSSpacer` between controls to push the trailing group to the far edge.",
    examples: [{ language: "ts", code: `import { row, NSSpacer, NSTextField } from "@foreign-views/appkit";

const status = row([
  new NSTextField({ text: "Library" }),
  new NSSpacer(),
  new NSTextField({ text: "12 books", secondary: true }),
], { spacing: 8, horizontalInset: 16 });` }],
    links: [controls.stack, { title: "Arrange Logbook’s toolbar", source: "apps/logbook/src/App.ts#L154-L159" }],
  },
  "appkit.column": {
    summary: "Return a vertical `NSStackView`. Set `layout.grow` on the child that should take up extra height when the window grows.",
    examples: [{ language: "ts", code: `import { column, NSTextField, NSTextView } from "@foreign-views/appkit";

const notes = column([
  new NSTextField({ text: "Notes", weight: "bold" }),
  new NSTextView({ text: "", editable: true, layout: { grow: true } }),
], { spacing: 8, padding: 16 });` }],
    links: [controls.stack, { title: "Build a details column", source: "apps/logbook/src/pages.ts#L89-L96" }],
  },
  "appkit.NSSplitView": {
    summary: "Place resizable views side by side inside a layout. Set `vertical: false` for a horizontal divider with views above and below it.",
    details: ["`position` gives the first divider’s distance in points. The host applies it when the value changes, so unrelated updates preserve a user’s drag."],
    links: [controls.split, { title: "Resize the controls beside Scope’s scene", source: "apps/scope/src/App.ts#L131-L136" }],
  },
  "appkit.NSSpacer": {
    summary: "Take up spare space in a stack. The constructor sets `grow: true` by default. Pass `{ width: 64, grow: false }` for a fixed horizontal gap.",
    links: [controls.spacer, { title: "Compare fixed and flexible space", source: "apps/logbook/src/App.ts#L154-L159" }],
  },
  "appkit.NSDivider": {
    summary: "Draw a one-point separator in the system separator color. Use `new NSDivider()` between rows or `new NSDivider(true)` between columns.",
    links: [controls.divider, { title: "Separate the sections of an inspector", source: "apps/logbook/src/App.ts#L164-L169" }],
  },
  "appkit.NSImageView": {
    summary: "Display an SF Symbol by its system name. Set `size` in points and `color` to an RGB integer. Give an icon that conveys meaning a label in `layout.accessible`.",
    links: [controls.symbol, { title: "Add a tinted symbol to Scope", source: "apps/scope/src/App.ts#L123-L125" }],
  },
  "appkit.NSButton": {
    summary: "Run `onPress` when the user activates the button. The callback receives no arguments. Keep the instance to change its `title` or `layout.disabled` with `set`.",
    details: ["For a symbol-only button, pass an empty `title`, a `symbol` name and an accessible label in `layout.accessible`."],
    links: [controls.button, { title: "Change a button title on press", source: "packages/appkit/tests/views.test.ts#L26-L41" }],
  },
  "appkit.NSSegmentedControl": {
    summary: "Choose one of 1–64 labels. The selection starts at index zero by default. Write the index from `onChange` back with `set({ selected })`.",
    details: ["When shortening or reordering the list, update `labels` and `selected` together. The control tracks the label revision and drops events from the previous order."],
    links: [controls.segments, { title: "Keep a filter and menu in sync", source: "apps/logbook/src/App.ts#L88-L98" }],
  },
  "appkit.NSTextField": {
    summary: "Display a read-only label. Assign `stringValue` to change its text. Enable `selectable` when people need to copy a code or identifier.",
    links: [controls.label, { title: "Update a selectable hex code", source: "apps/swatchbook/src/panels/AppKit.ts#L9-L36" }],
  },
  "appkit.NSSearchField": {
    summary: "Handle a query as it changes with `onChange` and handle Return with `onSubmit`. Use `focus()` for a Find command and `replace('')` to clear the query.",
    details: ["In `onChange(value, edit)`, check `edit.isCurrent()` after awaiting search results. A newer edit, reset or detach invalidates the previous request."],
    links: [controls.search, { title: "Discard late search results", source: "packages/appkit/tests/text.test.tsx#L50-L81" }],
  },
  "appkit.NSTextView": {
    summary: "Show scrollable plain text. Enable `editable` for typing and assign `string` to echo the latest accepted text. Use `replace(text)` for a deliberate reset when switching records.",
    links: [controls.editor, { title: "Load the selected record into the reader", source: "apps/logbook/src/App.ts#L71-L81" }],
  },
  "appkit.OpenFileButton": {
    summary: "Present a single-file sheet on press. `onOpen` receives the selected local path after confirmation. Canceling the sheet skips the callback.",
    details: ["A menu action can call `choose()` on the mounted button. Read the file in your handler and check that the request is still current before showing its contents."],
    links: [controls.openButton, { title: "Share the picker with the File menu", source: "apps/logbook/src/App.ts#L118-L136" }],
  },

  "appkit.stack": {
    summary: "Native descriptor for a stack with ordered children. Pass it to `nativeComponent` for JSX and set `vertical` to arrange children top to bottom.",
    links: [controls.stack, { title: "Group related controls for accessibility", source: "packages/appkit/tests/views.test.ts#L137-L145" }],
  },
  "appkit.split": {
    summary: "Native descriptor for a split container. Supply the pane contents as children and set a minimum width on each child to limit divider movement.",
    links: [controls.split, { title: "Constrain both panes in Logbook", source: "apps/logbook/src/App.ts#L169-L176" }],
  },
  "appkit.spacer": {
    summary: "Native descriptor for an empty view. When using the descriptor directly, set `layout: { grow: true }` to reproduce the flexible `NSSpacer` default.",
    links: [controls.spacer, { title: "Reserve room around a title", source: "apps/scope/src/App.ts#L123-L125" }],
  },
  "appkit.divider": {
    summary: "Native descriptor for a separator with no children. Set `vertical: true` for a one-point-wide rule and let its parent supply the height.",
    links: [controls.divider, { title: "Separate the table and its controls", source: "apps/logbook/src/pages.ts#L97-L102" }],
  },
  "appkit.symbol": {
    summary: "Native descriptor for a system symbol. Supply an SF Symbol name in `icon`. The host uses a 16-point symbol when `size` is omitted.",
    links: [controls.symbol, { title: "Choose a book symbol and tint", source: "apps/logbook/src/pages.ts#L78" }],
  },
  "appkit.button": {
    summary: "Pass this descriptor to `nativeComponent(button)` in React or Solid to render an AppKit push button. Use the same descriptor in a panel’s `requires` list.",
    links: [controls.button, { title: "Wrap the rotate button for React", source: "apps/swatchbook/src/panels/React.tsx#L6-L16" }],
  },
  "appkit.segments": {
    summary: "Native descriptor for single selection. When managing the props directly, start with a positive `revision` and increase it when labels change. Selecting a different index can keep the same revision.",
    links: [controls.segments, { title: "Reject an event from an older label order", source: "packages/appkit/tests/adapters.test.tsx#L72-L88" }],
  },
  "appkit.label": {
    summary: "Native descriptor for a read-only text field. Wrap it with `nativeComponent(label)` and pass the displayed string in `text`.",
    links: [controls.label, { title: "Make a copyable value in React", source: "apps/swatchbook/src/panels/React.tsx#L7-L14" }],
  },
  "appkit.search": {
    summary: "Native descriptor for a search field. Echo accepted text in `value` and increment `focusToken` when a command should move focus back to the field.",
    links: [controls.search, { title: "Send a search edit in a headless test", source: "apps/logbook/tests/App.test.ts#L45-L55" }],
  },
  "appkit.editor": {
    summary: "Native descriptor for a text editor. Increment `reset` to replace text deliberately. The editor still checks the revision and protects text composition.",
    links: [controls.editor, { title: "Compare edits in TypeScript, React and Solid", source: "packages/appkit/tests/text.test.tsx#L12-L47" }],
  },
  "appkit.openButton": {
    summary: "Native descriptor for the file picker button. Invoke the `choose` command from a user action and handle the path asynchronously through `onOpen`.",
    links: [controls.openButton, { title: "Test overlapping file reads", source: "apps/logbook/tests/App.test.ts#L68-L86" }],
  },

  "appkit.NSTableView": {
    summary: "Build a table from columns and rows. Call `updateRows` with complete replacements for existing IDs. Use `replaceRows` to add, remove or reorder records.",
    details: ["`set({ query })` filters the current rows in AppKit. Selection callbacks return a string ID or an empty string when selection clears. `reveal(id).focus()` brings the row into view and requests keyboard focus."],
    links: [controls.table, { title: "Batch edits and remount a table", source: "packages/appkit/tests/edits.test.ts#L57-L80" }],
  },
  "appkit.TableColumn": {
    summary: "Describe one column in display order. Set its initial `width` in points. `minWidth` defaults to 24. Map exact cell strings to RGB values in `colors` to highlight a status while keeping the text readable.",
    links: [controls.table, { title: "Color the Level column", source: "apps/logbook/src/App.ts#L54-L60" }],
  },
  "appkit.TableOptions": {
    summary: "Give `NSTableView` a column array and optional initial rows. Use `query` for case-insensitive text search and pair `filterValue` with a zero-based `filterColumn` for an exact match.",
    details: ["The table combines both filters. Clear an exact filter with `undefined`. An empty string matches an empty cell."],
    links: [controls.table, { title: "Combine search and a level filter", source: "apps/logbook/src/App.ts#L61-L65" }],
  },
  "appkit.TableRow": {
    summary: "Use a stable, unique, nonempty string ID and one string cell per column. Normalize IDs with `id.normalize('NFC')` before packing so JavaScript and Swift agree on their identity.",
    links: [controls.table, { title: "Check malformed cells and duplicate IDs", source: "packages/appkit/tests/edits.test.ts#L105-L116" }],
  },
  "appkit.describeColumns": {
    summary: "Validate 1–64 columns and return the JSON string for `columnSpec`. The width must be at least the column minimum and at most 100,000 points. Invalid dimensions throw a `RangeError`.",
    examples: [{ language: "ts", code: `import { describeColumns } from "@foreign-views/appkit";

const columnSpec = describeColumns([
  { title: "Time", width: 120, mono: true },
  { title: "Message", width: 320, minWidth: 160 },
]);` }],
    links: [controls.table, { title: "Supply the same columns to three renderers", source: "packages/appkit/tests/adapters.test.tsx#L10-L22" }],
  },
  "appkit.packRows": {
    summary: "Encode a complete table as a `Uint8Array`. Pass the column count as the second argument. Every row must supply that many cells, in order.",
    details: ["The snapshot limit is one million rows and 60 MiB. Keep the same bytes and revision when only the selection or query changes."],
    examples: [{ language: "ts", code: `import { describeColumns, packRows } from "@foreign-views/appkit";

const columns = [{ title: "Project", width: 180 }];
const rows = [{ id: "fv", cells: ["Foreign Views"] }];
const props = {
  columnSpec: describeColumns(columns),
  data: packRows(rows, columns.length),
  revision: 1,
};` }],
    links: [controls.table, { title: "Check snapshot reuse and rejected rows", source: "packages/appkit/tests/views.test.ts#L87-L107" }],
  },
  "appkit.packRowEdits": {
    summary: "Encode a nonempty group of replacement rows as a `Uint8Array`. The third argument is the positive revision the host last accepted. Send the result with a newer revision.",
    details: ["Mount a complete `packRows` snapshot first. A stale base or an unknown ID causes the host to reject the update. With `NSTableView`, call `updateRows` to let the class track the base."],
    examples: [{ language: "ts", code: `import { packRowEdits } from "@foreign-views/appkit";

// The host accepted a one-column snapshot at revision 3.
const patch = {
  data: packRowEdits([{ id: "fv", cells: ["Published"] }], 1, 3),
  revision: 4,
};` }],
    links: [controls.table, { title: "Apply a patch after an accepted snapshot", source: "packages/appkit/tests/adapters.test.tsx#L31-L44" }],
  },
  "appkit.table": {
    summary: "Native descriptor for a table whose full dataset fits in memory. Pair `describeColumns` and `packRows` with a positive `revision`. Increase the revision when the data changes to discard old selection events.",
    links: [controls.table, { title: "Wrap the descriptor for React and Solid", source: "packages/appkit/tests/adapters.test.tsx#L10-L23" }],
  },

  "appkit.PageOptions": {
    summary: "Configure a paged source with columns, a total of 0–1,000,000 rows and a reader. The default page holds 256 rows. Choose 128–1,024 to balance request frequency and payload size.",
    details: ["`onError(error, request)` identifies the range that failed. Use it to offer a retry. Errors from superseded requests are ignored."],
    links: [controls.pagedTable, { title: "Report a page failure in Logbook", source: "apps/logbook/src/pages.ts#L25-L43" }],
  },
  "appkit.PageRequest": {
    summary: "Read `count` rows starting at zero-based `start`. The final page can be shorter. Pass `signal` to abortable work so a jump, reload or last unsubscribe can stop it.",
    links: [controls.pagedTable, { title: "Check cancellation and the short final page", source: "packages/appkit/tests/paged.test.tsx#L73-L92" }],
  },
  "appkit.PageReader": {
    summary: "Return an array of rows or a promise for that array. Supply exactly the requested count in source order. A wrong length, invalid row or packed page over 4 MiB marks the current range as failed.",
    links: [controls.pagedTable, { title: "Generate only the requested records", source: "apps/logbook/src/pages.ts#L33-L41" }],
  },
  "appkit.PagedRows": {
    summary: "Create one data source per paged table. It tracks one current read, ignores late responses and publishes each accepted page to subscribers.",
    details: ["Call `reload(total, read)` after sorting or filtering to cancel pending work and invalidate cached pages. Omit either argument to keep its current value."],
    examples: [{ language: "ts", code: `import { PagedRows, PagedTableView } from "@foreign-views/appkit";

const source = new PagedRows({
  columns: [{ title: "Line", width: 100 }],
  total: 1_000_000,
  read: ({ start, count }) => Array.from({ length: count }, (_, i) => ({
    id: String(start + i),
    cells: [String(start + i + 1)],
  })),
});
const table = new PagedTableView(source);
table.reveal(999_999);` }],
    links: [controls.pagedTable, { title: "Cancel stale reads after a jump or reload", source: "packages/appkit/tests/paged.test.tsx#L55-L91" }],
  },
  "appkit.PagedTableView": {
    summary: "Subscribe to a `PagedRows` source while mounted. `reveal(index)` takes a zero-based position, while `onSelect` returns the loaded record’s string ID.",
    details: ["Use `retry()` to request failed ranges that are still needed. Change the row count or reader through `source.reload()`."],
    links: [controls.pagedTable, { title: "Jump to a line by number", source: "apps/logbook/src/pages.ts#L59-L75" }],
  },
  "appkit.pagedTable": {
    summary: "Native descriptor for tables that request ranges on demand. For React, spread the snapshot from `useSyncExternalStore(source.subscribe, source.get)` into the wrapped component.",
    links: [controls.pagedTable, { title: "Subscribe in React and Solid", source: "packages/appkit/tests/paged.test.tsx#L17-L31" }],
  },

  "appkit.SummaryRow": {
    summary: "Describe the lines a list draws with a positive numeric ID, `title` and `subtitle`. Use `trailing` for a date and `group` to filter available actions. Keep the full document in your app.",
    links: [controls.summaryList, { title: "Extract a summary from a message", source: "apps/mail/src/table.ts#L11-L16" }],
  },
  "appkit.SummaryMark": {
    summary: "Associate unread state and an optional RGB flag color with an existing summary ID. Omit the entry for a read, unflagged row.",
    links: [controls.summaryList, { title: "Build marks for Mail’s visible rows", source: "apps/mail/src/table.ts#L25-L32" }],
  },
  "appkit.SummaryAction": {
    summary: "Define a row menu command with an ID and visible label. Use `ifUnread`, `ifFlagged` and `exceptGroup` to choose which rows offer it.",
    details: ["Use one action ID for complementary conditions. Mail shows either Mark Message as Read or Mark Message as Unread and handles both with one command."],
    links: [controls.summaryList, { title: "Choose menu labels from the row state", source: "apps/mail/src/table.ts#L46-L54" }],
  },
  "appkit.SummaryListProps": {
    summary: "Pair packed row `data` with a positive `revision`. Advance it when the rows or their order change. Keep both values stable when updating `selection`, `marks` or menu actions.",
    details: ["Resolve the `id` in `onAction({ id, action })` against the current rows. A context menu can target a different row from the selection."],
    links: [controls.summaryList, { title: "Resolve selection and actions by ID", source: "apps/mail/src/table.ts#L56-L70" }],
  },
  "appkit.packSummaryRows": {
    summary: "Encode up to 100,000 summary rows as UTF-8 JSON bytes for `data`. IDs must be unique positive safe integers. A result over 32 MiB throws a `RangeError`.",
    examples: [{ language: "ts", code: `import { packSummaryRows, SummaryListView } from "@foreign-views/appkit";

const data = packSummaryRows([
  { id: 7, title: "Alba", subtitle: "Draft ready", trailing: "10:20" },
]);
const messages = new SummaryListView({ data, revision: 1 });` }],
    links: [controls.summaryList, { title: "Reuse the bytes for an unchanged list", source: "apps/mail/tests/table.test.tsx#L49-L62" }],
  },
  "appkit.packSummaryMarks": {
    summary: "Return the JSON string for `marks`. Supply the full current set of marked rows. Each ID may appear once and each flag must be an integer from `0x000000` through `0xffffff`.",
    examples: [{ language: "ts", code: `import { packSummaryMarks } from "@foreign-views/appkit";

const marks = packSummaryMarks([{ id: 7, unread: true, flag: 0xff8800 }]);
const cleared = packSummaryMarks([]);` }],
    links: [controls.summaryList, { title: "Check row IDs and flag colors", source: "packages/appkit/tests/summary-list.test.ts#L6-L10" }],
  },
  "appkit.SummaryListView": {
    summary: "Display a list of summaries with single selection. On a mounted list, `command('focus')` requests keyboard focus and `command('reveal', id)` scrolls to a row while preserving selection.",
    links: [controls.summaryList, { title: "Reveal a message without resending the list", source: "apps/mail/tests/table.test.tsx#L43-L46" }],
  },
  "appkit.summaryList": {
    summary: "Native descriptor for a two-line list with per-row actions. Wrap it with `nativeComponent(summaryList)` and keep a native handle to issue focus and reveal commands.",
    links: [controls.summaryList, { title: "Create Mail’s native message list", source: "apps/mail/src/Mailboxes.tsx#L115-L126" }],
  },

  "appkit.SplitView": {
    summary: "Use this constructor as the window root for AppKit navigation. Pass a child array with an optional toolbar, an optional leading sidebar and at least one content pane.",
    examples: [{ language: "ts", code: `import { SplitPane, SplitView, Toolbar } from "@foreign-views/appkit";
import { Text } from "@foreign-views/swiftui";

const library = new SplitView([
  new Toolbar([], { title: "Library" }),
  new SplitPane([new Text("Books")]),
]);` }],
    links: [{ id: "api-components-split-view", title: "SplitView layout" }, navigation],
  },
  "appkit.SplitPane": {
    summary: "Wrap one content view in each pane of a `SplitView`. Pass sizing props after the child array. Set an initial `width` on earlier panes and leave room for the last pane to grow.",
    links: [{ id: "api-components-split-pane", title: "SplitPane sizing" }, navigation,
      { title: "Limit the width of Mail’s list", source: "apps/mail/src/App.tsx#L119-L122" }],
  },
  "appkit.Toolbar": {
    summary: "Install window commands inside `SplitView`. Use the `Button`, `Menu`, `Divider` and `TextField` constructors from `@foreign-views/swiftui` for the child array. AppKit turns a single text field into toolbar search.",
    links: [{ id: "api-components-toolbar", title: "Toolbar commands and search" }, navigation,
      { title: "Handle Return in Mail search", source: "apps/mail/src/controls.tsx#L105-L108" }],
  },
  "appkit.ToolbarGroup": {
    summary: "Keep related buttons and menus together in the toolbar. Pass group props after the children, for example `{ disabled: true }` when a command needs a selection.",
    links: [{ id: "api-components-toolbar-group", title: "ToolbarGroup children" }, navigation,
      { title: "Disable commands without a selected message", source: "apps/mail/src/controls.tsx#L76-L88" }],
  },
  "appkit.Sidebar": {
    summary: "Pass source-list sections and rows in the first argument. Omit `collapsed` for native visibility, or store the boolean from `onCollapsedChange` and send it back as `collapsed`.",
    links: [{ id: "api-components-sidebar", title: "Sidebar visibility" }, navigation,
      { title: "Connect Mail’s sidebar to its toolbar", source: "apps/mail/src/App.tsx#L115-L118" }],
  },
  "appkit.SidebarSection": {
    summary: "Group sidebar items under a required `label`. Sections start open. Set `defaultExpanded: false` for an initially closed group, or pair `expanded` with `onExpandedChange` to own its state.",
    links: [{ id: "api-components-sidebar-section", title: "SidebarSection disclosure" }, navigation,
      { title: "Start Mail accounts closed", source: "apps/mail/src/Mailboxes.tsx#L52-L56" }],
  },
  "appkit.SidebarItem": {
    summary: "Pass `[]` as the first argument for a leaf, or include child items for a folder. Supply a `label` and an `onPress` action. Folders start closed.",
    details: ["Use `selected` for the active row. To keep folders open across filtering, store disclosure by folder ID and pass the saved value back as `expanded` when rebuilding each row."],
    examples: [{ language: "ts", code: `import { SidebarItem } from "@foreign-views/appkit";

const books = new SidebarItem([], {
  label: "Books",
  onPress() { books.set({ selected: true }); },
});` }],
    links: [{ id: "api-components-sidebar-item--onExpandedChange", title: "Handle disclosure changes" }, navigation,
      { title: "Build nested Mail folders with row menus", source: "apps/mail/src/Mailboxes.tsx#L36-L45" }],
  },
  "appkit.SidebarFooter": {
    summary: "Pin one view below the scrolling rows. Pass it in a single-element array and set `height` in points on the footer. Wrap several controls in a stack first.",
    links: [{ id: "api-components-sidebar-footer", title: "SidebarFooter layout" }, navigation,
      { title: "Pin Mail’s download progress", source: "apps/mail/src/Mailboxes.tsx#L57-L68" }],
  },

  "appkit.createHotState": {
    summary: "Retain plain data across successful development reloads. Call inside the view builder with a unique key, then read and mutate the returned `value`. Changing it does not update controls automatically.",
    details: ["The runner uses `structuredClone` to snapshot the value. Keep native views and callbacks outside it. Increase the positive version when the data shape changes. Outside a development session, each call starts with the initial value."],
    examples: [{ language: "ts", code: `import { createHotState, NSButton } from "@foreign-views/appkit";

export const windowOptions = { title: "Counter", width: 320, height: 200 };

export default function Counter() {
  const clicks = createHotState("counter/clicks", 0);
  const button = new NSButton({
    title: String(clicks.value),
    onPress() { button.set({ title: String(++clicks.value) }); },
  });
  return button;
}`, note: "In a development window, press the button and save an edit. The count survives until you change the key or version, or restart the app." }],
    links: [{ title: "Reset stored state on a version change", source: "packages/appkit/tests/refresh.test.ts#L51-L76" }],
  },
  "appkit.onHotDispose": {
    summary: "Register cleanup synchronously while a development build creates its views. The runner calls cleanups in reverse order on replacement, rejection or shutdown. Outside a development build, registration has no effect.",
    examples: [{ language: "ts", code: `import { onHotDispose } from "@foreign-views/appkit";

function beginRead() {
  const controller = new AbortController();
  onHotDispose(() => controller.abort());
  return controller.signal;
}`, note: "Call this helper from the view builder and pass the signal to an operation that supports cancellation." }],
    links: [{ title: "Cancel unfinished work on reload", source: "apps/logbook/src/App.ts#L17-L27" },
      { title: "Verify cleanup after a rejected build", source: "tools/check/refresh/appkit.ts#L88-L90" }],
  },
  "appkit.createAppKitReload": {
    summary: "Give a custom Bun development runner a `reload()` method and a `stop()` cleanup. The entry must export `windowOptions` and a default function that returns a view.",
    details: ["Await each reload before starting the next. The mount callback receives the new view and window options. If mounting throws, the runner disposes the failed build and keeps the previous build’s cleanup registered."],
    examples: [{ language: "ts", code: `import { createAppKitReload } from "@foreign-views/appkit/dev";
import { mount } from "@foreign-views/appkit/testing";

const runner = createAppKitReload("apps/logbook/src/App.ts", (view, options) => {
  const test = mount(view);
  try { console.log(options.title, test.nodes().length); }
  finally { test.unmount(); }
});
try { await runner.reload(); }
finally { runner.stop(); }`,
      note: "Run with Bun from the SDK checkout to inspect one build in memory." }],
    links: [{ title: "Exercise successful and failed reloads", source: "tools/check/refresh/appkit.ts#L60-L86" }],
  },
  "appkit.devAppKit": {
    summary: "Watch a TypeScript entry and its local imports with Bun. The first successful build opens a window. Later successful builds replace its content while retaining the same window and scheduler.",
    details: ["The returned function stops watching and disposes the current build. The checkout’s development command already sets up the worker and hot session."],
    examples: [{ language: "ts", code: `import { launch, startHotSession } from "@foreign-views/core";
import { devAppKit } from "@foreign-views/appkit/dev";

launch(() => {
  startHotSession();
  return devAppKit("apps/logbook/src/App.ts");
});`,
      note: "This development entry opens Logbook on macOS. Run it from the SDK checkout with the debug host built." }],
    links: [{ title: "Start the development worker", source: "tools/cli/dev.ts#L42-L53" }],
  },

  "appkit.EmbeddedView": {
    summary: "Return a root `view` and an `update(input)` method from an embedded builder. Update the existing controls when Swift sends new input. Use the optional `dispose()` to release resources on teardown.",
    links: [{ title: "Keep controls across Swift input changes", source: "apps/swatchbook/src/panels/AppKit.ts#L27-L40" },
      { title: "Dispose work in a panel test", source: "packages/core/tests/fixtures/embedded/AppKit.ts#L11-L16" }],
  },
  "appkit.embed": {
    summary: "Register one panel for a Swift-owned window. Swift supplies the first input to the builder and later inputs to `update`. Call `send` from a handler to return a JSON message to Swift.",
    details: ["List native descriptors in `requires` to check host support before rendering. The builder can retain local state for the lifetime of the panel."],
    examples: [{ language: "ts", code: `import { button, NSButton } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";

embed<string, { accepted: boolean }>((title, send) => {
  const view = new NSButton({ title, onPress: () => send({ accepted: true }) });
  return { view, update(next) { view.set({ title: next }); } };
}, { requires: [button] });`,
      note: "Bundle this entry for a Swift panel that sends a string title and receives an object with a boolean `accepted` field." }],
    links: [{ title: "Send a rotation from Swatchbook", source: "apps/swatchbook/src/panels/AppKit.ts#L6-L11" }],
  },
  "appkit.mount": {
    summary: "Render a view into an in-memory test tree without opening a window. The result exposes `nodes`, `send`, recorded packets, commits and errors. Call `unmount()` in a `finally` block.",
    details: ["For AppKit module controls, send a `native` event with the JSON event name and any value. Use a node from the same test tree."],
    examples: [{ language: "ts", code: `import { NSButton } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";

let presses = 0;
const ui = mount(new NSButton({ title: "Add", onPress() { presses++; } }));
try {
  ui.send(ui.nodes("native")[0], "native", JSON.stringify({ name: "onPress" }));
  if (presses !== 1) throw Error("Expected one press");
} finally {
  ui.unmount();
}` }],
    links: [{ title: "Inspect an event and its resulting commit", source: "packages/appkit/tests/views.test.ts#L26-L42" }],
  },
};
