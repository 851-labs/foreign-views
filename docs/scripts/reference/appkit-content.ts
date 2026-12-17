import type { Example } from "../../src/reference/model";

export type Guide = {
  summary: string;
  details: string[];
  terms: string[];
  fields: Record<string, string>;
  methods?: Record<string, string>;
  helpers?: Record<string, string>;
  records?: Record<string, Record<string, string>>;
  commands?: Record<string, string>;
  related: string[];
  guide: [title: string, id: string];
  demo: [title: string, source: string, find: string];
  test: string;
  example: Example;
};

// Each example is a complete entry for the AppKit development runner.
function example(title: string, imports: string, body: string, result: string): Example {
  const code = `import { ${imports} } from "@foreign-views/appkit";

export const windowOptions = { title: "${title}", width: 520, height: 290 };

export default function App() {
${body.split("\n").map(line => "  " + line).join("\n")}
}`;
  return {
    title, language: "ts", code,
    note: "In a macOS SDK checkout with dependencies installed, save as `App.ts`. Run `bun run dev App.ts` to open a development window. " + result,
  };
}

const shortcut = "A single key such as `\"o\"` adds a Command shortcut. Leave it out if a menu item already owns that shortcut.";
const textEdit = "AppKit owns the selection and the text an input method is still composing. Echo committed text with `set`. After asynchronous work, check `edit.isCurrent()` before applying results. A later edit, a reset or detachment invalidates the token.";
const focusToken = "Change this integer to request keyboard focus after the native update. Calling `focus()` advances it for you.";
const reset = "Change this integer with the text to force a reset. AppKit rejects stale writes and preserves active text composition, even during a reset.";
const font = "Font size in points. The default is 13 and the native control clamps the size to 1–512.";
const logbook = (title: string, find: string): Guide["demo"] => [title, "apps/logbook/src/App.ts", find];
const views = "packages/appkit/tests/views.test.ts";
const input = "packages/appkit/tests/text.test.tsx";
const lifetime: Guide["guide"] = ["Own a view", "view-lifetime"];
const editing: Guide["guide"] = ["Text edits and selection", "text-edits"];

export const controls: Record<string, Guide> = {
  NSStackView: {
    summary: "Arrange a row or column of native controls. Reorder existing children while keeping their native handles.",
    details: [
      "Use `row` for a horizontal stack or `column` for a vertical one. Space along the stack follows each child’s preferred size. Give the flexible child `layout: { grow: true }` or insert an `NSSpacer`.",
      "Call `setChildren` with the same instances to reorder them. A child belongs to one parent at a time. Removing a subtree releases its handles and discards queued callbacks.",
    ],
    terms: ["row", "column", "arranged subviews", "group controls", "cross-axis alignment"],
    fields: {
      views: "Pass an ordered array of unattached views. An empty array lets you add content later.",
      vertical: "Defaults to `false`. The `row` and `column` helpers override this option.",
      spacing: "Gap between adjacent views in points. Defaults to zero.",
      padding: "Inset on all four edges in points. Defaults to zero.",
      horizontalInset: "Override padding on the left and right. Stack insets, spacing and radius accept 0–100,000 points.",
      verticalInset: "Override padding on the top and bottom.",
      accessibilityGroup: "Expose related controls as a group. Give it a name with `layout.accessible`. Its children keep their actions.",
      align: "Columns default to `fill`. Rows default to `center`, with `leading` at the top and `trailing` at the bottom.",
      background: "Layer fill as an RGB integer such as `0x243047`. Leave it out for a transparent stack.",
      radius: "Corner radius of the stack layer in points. Defaults to zero.",
    },
    helpers: {
      row: "Return a horizontal stack with the supplied views and options.",
      column: "Return a vertical stack that fills its width by default.",
    },
    related: ["NSSpacer", "NSDivider", "NSSplitView"],
    guide: lifetime, demo: logbook("Logbook toolbar", "const toolbar ="), test: views,
    example: example("Reorder a stack", "column, NSButton, NSTextField", `const first = new NSTextField({ text: "Design" });
const second = new NSTextField({ text: "Review" });
const steps = column([first, second], { spacing: 8 });
const flip = new NSButton({
  title: "Reverse",
  onPress() { steps.setChildren([...steps.children].reverse()); },
});
return column([steps, flip], { padding: 48, spacing: 20 });`,
      "Click Reverse twice. The labels trade places and then return to their original order."),
  },
  NSSplitView: {
    summary: "Put resizable panes around a draggable divider, for example a list beside a reading pane.",
    details: [
      "Supply two views and set a minimum size on each pane. AppKit gives the first pane more resistance to resizing than the second.",
      "A user drag stays in AppKit. Reapplying the same `position` leaves that adjustment alone. Use the window-level `SplitView` for a toolbar and collapsible sidebar.",
    ],
    terms: ["resizable panes", "splitter", "drag divider"],
    fields: {
      views: "Each view becomes an arranged pane in array order. Use `setChildren` to replace or reorder panes.",
      vertical: "Defaults to `true` for a vertical divider and side-by-side panes. Use `false` to stack panes above and below.",
      position: "Distance to the first divider in points. The host applies a changed value once two panes have a nonzero layout.",
    },
    related: ["NSStackView", "NSDivider"],
    guide: ["TypeScript with AppKit", "appkit"], demo: logbook("Logbook reading pane", "new NSSplitView("), test: "apps/logbook/tests/App.test.ts",
    example: example("Resize two panes", "column, NSSplitView, NSTextField", `function pane(text: string) {
  return column([new NSTextField({ text })], {
    padding: 40, layout: { minWidth: 160 },
  });
}
return new NSSplitView([pane("Notes"), pane("First draft")], {
  position: 200,
});`, "Drag the divider. The two panes resize until one reaches its minimum width."),
  },
  NSSpacer: {
    summary: "Let empty space expand inside a stack so the controls on either side stay apart.",
    details: [
      "Pass the layout object directly. A spacer starts with `grow: true`, which lowers its resistance to stretching on both axes. For a fixed gap, set a width or height and `grow: false`.",
      "Later calls to `set` take a patch such as `{ layout: { width: 24, grow: false } }`. A layout patch replaces the previous layout object.",
    ],
    terms: ["flexible space", "gap", "push to trailing edge"],
    fields: { layout: "The constructor accepts a `NativeLayout` directly. Use `minWidth` or `minHeight` to keep a minimum gap as the window shrinks." },
    related: ["NSStackView", "NSDivider"], guide: lifetime, demo: logbook("Flexible toolbar gap", "new NSSpacer()"), test: "apps/logbook/tests/App.test.ts",
    example: example("Separate two labels", "row, NSSpacer, NSTextField", `return row([
  new NSTextField({ text: "Drafts" }),
  new NSSpacer({ minWidth: 12 }),
  new NSTextField({ text: "3", secondary: true }),
], { padding: 42 });`, "Resize the window. The count stays at the trailing edge."),
  },
  NSDivider: {
    summary: "Draw a one-point system separator between groups in a stack.",
    details: [
      "Let the stack stretch the long edge. A column already uses `align: \"fill\"`. For a vertical divider in a row, request fill or supply `layout.height` with `set`.",
      "Pass the orientation as a Boolean to the constructor. Use `set({ vertical: true })` to change the constrained dimension later.",
    ],
    terms: ["horizontal rule", "separator", "vertical line"],
    fields: { vertical: "Defaults to `false` for a horizontal line. Passing `true` constrains the width to one point instead of the height." },
    related: ["NSStackView", "NSSplitView"], guide: lifetime, demo: logbook("Details separator", "new NSDivider()"), test: "apps/logbook/tests/App.test.ts",
    example: example("Separate sections", "column, NSDivider, NSTextField", `return column([
  new NSTextField({ text: "Recent", weight: "bold" }),
  new NSDivider(),
  new NSTextField({ text: "Design notes" }),
], { padding: 44, spacing: 12 });`, "The rule spans the column between its left and right insets."),
  },
  NSTextField: {
    summary: "Display a read-only label. Allow copying, wrap long lines or update its text from another control.",
    details: [
      "The host creates an AppKit label. Enable `selectable` to copy a value with Command-C. For typing, use `NSSearchField` or an editable `NSTextView`.",
      "Assign `stringValue` to replace the displayed text without rebuilding the label. Reading it returns the most recent TypeScript value.",
    ],
    terms: ["label", "copy text", "read only", "wrap text", "monospaced"],
    fields: {
      text: "Display this string. Pass an empty string to reserve a label for a later update.",
      size: font,
      weight: "Use `medium`, `semibold`, `bold` or `heavy`. Other strings and omitted values use regular weight.",
      secondary: "Use the system secondary label color for supporting text.",
      color: "Override the label color and `secondary` with an RGB integer such as `0x12624A`.",
      mono: "Choose the monospaced system font, preserving size and weight.",
      truncate: "Truncate the tail. One line always truncates. Multiple lines wrap by default.",
      selectable: "Allow text selection and copying. Defaults to `false` and never makes this label editable.",
      lines: "Maximum lines. Defaults to one. Use zero to let text wrap without a line limit.",
    },
    methods: { stringValue: "Read or assign the current text. Assignment calls `set({ text })`." },
    related: ["NSTextView", "NSSearchField"], guide: lifetime,
    demo: ["Selectable color code", "apps/swatchbook/src/panels/AppKit.ts", "const code ="], test: views,
    example: example("Copy a reference", "column, NSTextField", `const code = new NSTextField({
  text: "FV-2048", selectable: true, mono: true, size: 20,
});
return column([
  new NSTextField({ text: "Reference", secondary: true }),
  code,
], { padding: 48, spacing: 6 });`, "Select the reference and press Command-C to copy it."),
  },
  NSImageView: {
    summary: "Show a system symbol beside a label or use a named icon to communicate status.",
    details: [
      "Use a system symbol name available on the target Mac. An unknown name yields an empty image. A symbol alone has no built-in description here.",
      "Name a meaningful symbol with `layout.accessible`. Hide a redundant one from assistive technology with `layout.accessibilityHidden`.",
    ],
    terms: ["SF Symbols", "system symbol", "tint", "icon"],
    fields: {
      icon: "Name of an SF Symbol, for example `checkmark.circle.fill`.",
      size: "Point size of the medium-weight symbol. Defaults to 16 and clamps to 1–512.",
      color: "Tint as an RGB integer. Omit it to let the system choose the tint.",
    },
    related: ["NSTextField", "NSButton"], guide: ["Mix native views", "hybrid"],
    demo: ["Scope toolbar icon", "apps/scope/src/App.ts", "new NSImageView("], test: "apps/logbook/tests/App.test.ts",
    example: example("Show sync status", "NSImageView, NSTextField, row", `const saved = new NSImageView({
  icon: "checkmark.circle.fill", size: 20, color: 0x24854A,
  layout: { accessibilityHidden: true },
});
return row([saved, new NSTextField({ text: "Saved" })], {
  spacing: 8, padding: 44,
});`, "The checkmark reinforces the adjacent Saved label without announcing it twice."),
  },
  NSButton: {
    summary: "Run a callback from a push button, with an optional system symbol and Command shortcut.",
    details: [
      "AppKit sends one `onPress` action per activation. Synchronous updates in the callback share a commit. To prevent activation, set `layout.disabled`.",
      "Use an empty title for an icon-only button and supply `layout.accessible`. A tooltip in `layout.help` can explain the action to pointer users.",
    ],
    terms: ["push button", "click", "keyboard shortcut", "target action"],
    fields: {
      title: "Text beside the symbol, or the whole label when there is no symbol.",
      symbol: "An SF Symbol name. AppKit puts it before a nonempty title or centers it when the title is empty.",
      prominent: "Use the system accent color on the bezel. Defaults to `false`.",
      shortcut,
      borderless: "Remove the button border. Defaults to `false`.",
      onPress: "Runs on activation with no payload. Replacing this handler keeps the button’s native identity.",
    },
    related: ["OpenFileButton", "NSSegmentedControl"], guide: ["Application menus", "application-menu"],
    demo: ["Swatchbook rotate button", "apps/swatchbook/src/panels/AppKit.ts", "const turn ="], test: views,
    example: example("Count presses", "column, NSButton, NSTextField", `let count = 0;
const label = new NSTextField({ text: "0", size: 28 });
const add = new NSButton({
  title: "Add one", symbol: "plus", shortcut: "k",
  onPress() { label.stringValue = String(++count); },
});
return column([label, add], { padding: 44, spacing: 12 });`,
      "Click Add one or press Command-K. Both actions increment the same label."),
  },
  NSSegmentedControl: {
    summary: "Let someone pick one option from a short, ordered set. Keep the selection valid as labels change.",
    details: [
      "Store the zero-based index from `onChange` with `set({ selected })`. If a change removes the selected item, send the new labels and a valid index in the same call.",
      "The constructor copies the labels. Changing their text or order advances the revision and rejects clicks from the old order. A selection change alone keeps the revision.",
    ],
    terms: ["segments", "filter tabs", "single selection", "SegmentOptions"],
    fields: {
      labels: "Supply 1–64 well-formed strings in display order.",
      selected: "Index into `labels`. The constructor defaults to zero. The raw descriptor requires an explicit index.",
      onChange: "Receives the index the user selected. Update your model and any dependent content together.",
      revision: "The class starts at 1 and manages this field. When using the raw descriptor, increase it whenever the label array changes meaning or order.",
    },
    methods: { set: "Update labels and selection together. The class rejects invalid indices and attempts to set `revision` directly." },
    related: ["NSButton", "NSTableView"], guide: ["Change a segmented control", "segments"],
    demo: logbook("Logbook severity filter", "const filters ="), test: "packages/appkit/tests/adapters.test.tsx",
    example: example("Pick a range", "column, NSSegmentedControl, NSTextField", `const labels = ["Day", "Week", "Month"];
const range = new NSTextField({ text: labels[0] });
const picker = new NSSegmentedControl({
  labels,
  onChange(selected) {
    picker.set({ selected });
    range.stringValue = labels[selected];
  },
});
return column([picker, range], { padding: 42, spacing: 12 });`,
      "Choose Month. The third segment stays selected and the label reads Month."),
  },
  OpenFileButton: {
    summary: "Present a single-file sheet and receive the chosen local path.",
    details: [
      "Open the sheet from a press, shortcut or another explicit user action such as a File menu command. The control needs an attached window. While a sheet is open, another request has no effect.",
      "Canceling sends no event. Detaching the button cancels its sheet. Read the path through your app’s available file APIs. In a JavaScriptCore window or Swift-owned panel, a native service can handle that work.",
    ],
    terms: ["NSOpenPanel", "file picker", "choose file", "open sheet"],
    fields: {
      title: "Label for the button that presents the sheet.",
      symbol: "Optional SF Symbol before the title.",
      shortcut,
      onOpen: "Receives one local file path after confirmation. The button supplies no file contents and accepts no directories.",
    },
    methods: { choose: "Call from a mounted menu or button handler. Sends a one-time `choose` command, which a disabled button ignores." },
    commands: { choose: "Present the same single-file sheet from a native handle. The selected path arrives through `onOpen`." },
    related: ["NSButton", "NSTextView"], guide: ["Application menus", "application-menu"],
    demo: logbook("Logbook file chooser", "const open ="), test: "apps/logbook/tests/App.test.ts",
    example: example("Choose a file", "column, OpenFileButton, NSTextField", `const path = new NSTextField({ text: "No file", selectable: true });
const open = new OpenFileButton({
  title: "Choose file", symbol: "folder", shortcut: "o",
  onOpen(value) { path.stringValue = value; },
});
return column([open, path], { padding: 42, spacing: 16 });`,
      "Press Command-O and choose a file to display its path. Canceling a second sheet keeps the first path."),
  },
  NSSearchField: {
    summary: "Filter as someone types, submit a query with Return or move keyboard focus into the search field.",
    details: [
      textEdit,
      "Use `onChange` for live filtering and `onSubmit` for a deliberate action. If you clear the field programmatically, reset any related filter state in the same handler.",
    ],
    terms: ["search", "query", "filter", "input method", "NativeEdit", "isCurrent", "Return"],
    fields: {
      placeholder: "Hint shown while the field is empty. Give the control a stable accessible name with `layout.accessible`.",
      value: "Text supplied by your app. Omitting it lets AppKit keep the current text between updates.",
      focusToken, reset,
      onChange: "Receives the full committed query and an edit token. Intermediate marked text stays in AppKit.",
      onSubmit: "Receives the current query when the search action fires, including Return. Submitting does not advance the edit revision.",
    },
    methods: {
      focus: "Request first-responder status on the next main-thread update. Returns this field for chaining.",
      replace: "Send a deliberate replacement even when the last TypeScript value is identical. Invalidates pending edit tokens.",
    },
    related: ["NSTextView", "NSTableView"], guide: editing,
    demo: logbook("Live log search", "const query ="), test: input,
    example: example("Filter filenames", "column, NSSearchField, NSTextField", `const files = ["Guide.md", "Notes.md", "Logo.png"];
const result = new NSTextField({ text: files.join(", ") });
const search = new NSSearchField({
  placeholder: "Find a file", layout: { accessible: "Files" },
  async onChange(value, edit) {
    search.set({ value });
    const hits = await Promise.resolve(files.filter(f => f.includes(value)));
    if (edit.isCurrent()) result.stringValue = hits.join(", ") || "No matches";
  },
});
return column([search, result], { padding: 42, spacing: 12 });`,
      "Enter `.md` to leave two filenames. Clear the field to see all three."),
  },
  NSTextView: {
    summary: "Present scrollable plain text or turn on editing for a multiline draft.",
    details: [
      textEdit,
      "Ordinary text updates preserve selection within complete characters. `replace` requests a reset and scrolls to the start. The editor supports selection and undo, and disables smart quote and dash substitution.",
    ],
    terms: ["editor", "multiline", "plain text", "draft", "undo", "NativeEdit", "isCurrent"],
    fields: {
      text: "Initial text and subsequent app-supplied content. Use an empty string for a blank editor.",
      editable: "Defaults to read-only. Set `true` to allow typing and editing with the usual macOS shortcuts.",
      mono: "Use a monospaced system font for logs or code.",
      size: font,
      padding: "Inset around the text in points. Defaults to 8 and clamps negative values to zero.",
      background: "RGB integer for the scroll view and text background. Defaults to the system text background.",
      reset,
      onChange: "Receives the full committed string and edit token. A programmatic write does not echo another change.",
    },
    methods: {
      string: "Read the TypeScript text or assign an ordinary update. To keep it current during typing, assign the value from `onChange`.",
      replace: "Set the text and increment the reset token. Use this when switching documents or clearing an unsaved draft.",
    },
    related: ["NSTextField", "NSSearchField"], guide: editing, demo: logbook("Logbook document reader", "const reader ="), test: input,
    example: example("Edit a draft", "column, NSButton, NSTextView", `const editor = new NSTextView({
  text: "First draft", editable: true,
  layout: { grow: true, accessible: "Draft" },
  onChange(text) { editor.string = text; },
});
const clear = new NSButton({
  title: "Clear draft", onPress() { editor.replace(""); },
});
return column([editor, clear], { padding: 42, spacing: 12 });`,
      "Type a second line and press Command-Z to undo an edit. Clear draft resets the editor."),
  },
  NSTableView: {
    summary: "Load a keyed snapshot into reusable AppKit cells. Filter locally, keep selection by ID and send only rows that changed.",
    details: [
      "Give each row a unique, nonempty NFC string ID and one string per column. A snapshot supports up to one million rows, 64 columns and 60 MiB. Use a paged table if loading the entire dataset is expensive.",
      "Use the arrow keys after `focus()`. A click or key move returns an ID, so reordering the snapshot can preserve selection. `reveal(id)` also scrolls to the matching visible row.",
    ],
    terms: ["data grid", "table rows", "sparse edits", "filter", "reusable cells", "TableOptions"],
    fields: {
      columns: "Provide 1–64 column descriptions. The constructor serializes them once. Build a new table to change the column definitions.",
      rows: "Initial snapshot. Defaults to an empty array. Replace or edit rows through the table methods.",
      selection: "Selected row ID. A reload tries to keep the selected key when it is still visible.",
      query: "Case-insensitive substring search across the joined cells. AppKit trims the query and combines it with any exact filter.",
      filterColumn: "Zero-based column for an exact filter. Defaults to zero and must be in range.",
      filterValue: "Match the entire cell in `filterColumn`. Pass `undefined` to remove the filter. An empty string matches an empty cell.",
      reuse: "Reuse native rows and cells by default. Use `false` to compare allocation costs.",
      selectFirst: "When a requested or previous key is missing, select the first visible result and report a changed selection.",
      onSelect: "Receives a stable string ID or an empty string when selection clears. Events from an outdated dataset are dropped.",
      onCount: "Receives the visible result count after a full reload or filtering. A cell-only refresh can skip this callback.",
      revision: "The class starts at 1 and advances on data changes. With the descriptor, send a higher revision for new data.",
      data: "The class packs the rows. For direct descriptor use, start with `packRows` and apply edits only against an accepted snapshot.",
      ...tableFields(),
    },
    methods: {
      set: "Patch appearance, filters and callbacks. The class rejects `columnSpec`, `revision` and `data` in a patch.",
      replaceRows: "Replace all records and advance the revision. Use for insertions, removals and sorting.",
      updateRows: "Replace complete rows by existing ID in one call. Unknown keys, duplicate IDs or a cell-count mismatch reject the group. Unchanged rows send nothing.",
      reveal: "Select and scroll to a visible ID. Repeated calls work even when the same key stays selected. An empty key throws.",
      focus: "Request keyboard focus so the arrow keys can move through results.",
    },
    helpers: {
      describeColumns: "Validate widths and serialize columns for descriptor-based tables.",
      packRows: "Build the length-prefixed UTF-8 snapshot for a first mount or replacement. Keep the same bytes for selection-only updates.",
      packRowEdits: "Pack complete replacement rows with the last accepted base revision. A stale base is rejected. Remount with a full snapshot.",
    },
    records: {
      TableColumn: columnFields(),
      TableRow: {
        id: "Unique, nonempty NFC key. Keep it stable across filters and reordered snapshots.",
        cells: "One plain text value per column in declaration order.",
      },
    },
    related: ["PagedTableView", "SummaryListView", "NSSearchField"], guide: ["Filter and edit a table", "native-table"],
    demo: logbook("Logbook results", "const table ="), test: "packages/appkit/tests/edits.test.ts",
    example: example("Filter a table", "column, NSSearchField, NSTableView", `const table = new NSTableView({
  columns: [{ title: "Project", width: 300 }],
  rows: [{ id: "a", cells: ["Atlas"] }, { id: "b", cells: ["Beacon"] }],
  selectFirst: true, layout: { grow: true },
});
const search = new NSSearchField({
  placeholder: "Filter projects",
  onChange(query) { table.set({ query }); },
  onSubmit() { table.focus(); },
});
return column([search, table], { padding: 40, spacing: 10 });`,
      "Type `bea` to select Beacon, press Return to focus the table, then clear the search to restore both rows."),
  },
  PagedTableView: {
    summary: "Browse a large dataset by requesting only the visible pages and their neighbors.",
    details: [
      "Create one `PagedRows` source per table. AppKit prioritizes visible ranges and caches up to six visible pages plus two neighbors. It shows Loading… while a request runs and Unavailable after failure.",
      "Pass the request signal to abortable work. A jump can supersede a request. Late completions are ignored. Detaching the last subscriber cancels the read. Reload the source after sorting or filtering.",
    ],
    terms: ["paged table", "virtual scrolling", "page reader", "cancellation", "PageOptions", "AbortSignal"],
    fields: {
      source: "Pass a `PagedRows` instance as the first argument. The view subscribes on mount and unsubscribes when detached.",
      targetRow: "Zero-based row index to select and scroll into view. Use `reveal` for repeated jumps.",
      retryToken: "Change this token to clear failed pages and request missing visible data again.",
      onSelect: "Receives the stable row ID once the selected row has loaded, or an empty string when selection clears.",
      total: "Number of rows in the current source, from zero through one million.",
      pageSize: "Rows in a full page. The source defaults to 256 and accepts 128–1,024.",
      revision: "The data source advances this on reload. A new revision invalidates cached pages and pending selection.",
      pageStart: "Zero-based offset of a returned page. It must be a multiple of the page size.",
      pageToken: "Positive response identifier that distinguishes successive page results within the revision.",
      failed: "Marks a failed request. That response has no packed data.",
      onRequest: "Receives a page start or −1 to cancel. `PagedRows` handles this event and invokes your reader with a bounded range.",
      data: "Packed bytes for one page, up to 4 MiB. The source enforces the requested row count, including a short final page.",
      ...tableFields(),
    },
    methods: {
      set: "Change presentation or event handlers. Keep snapshot fields on `PagedRows`.",
      reveal: "Select and scroll to a zero-based row. Noninteger or out-of-range positions throw.",
      focus: "Request keyboard focus for arrow-key navigation.",
      retry: "Clear failed ranges and retry those still needed by the current viewport.",
    },
    helpers: {
      PagedRows: "Build a source that owns the current read and revision. The view connects it automatically.",
      "PagedRows.reload": "Abort outstanding work and replace the reader or row count. An omitted argument keeps its current value.",
      "PagedRows.get": "Read the current immutable snapshot for a React or Solid native component.",
      "PagedRows.subscribe": "Observe snapshot changes. Call the returned function to unsubscribe and release any final pending read.",
    },
    records: {
      PageOptions: {
        columns: "Use the same 1–64 column descriptions as `NSTableView`. The column layout is fixed for this source.",
        total: "Total number of rows in the backing data, including unloaded ranges.",
        pageSize: "Choose 128–1,024 rows per page. Defaults to 256.",
        read: "Return exactly `count` rows in order, directly or as a promise. Each row needs a stable string ID and one string per column.",
        onError: "Receives the error and the failed request. Explain the failure to the user and offer `retry()`.",
      },
      PageRequest: {
        start: "Absolute zero-based index of the first requested row.",
        count: "Exact number of rows needed. Only the last range can be shorter than the configured page size.",
        signal: "Watch for cancellation or pass this signal to an abortable data reader.",
      },
    },
    related: ["NSTableView", "SummaryListView"], guide: ["Paging on demand", "native-pages"],
    demo: ["Logbook million-row browser", "apps/logbook/src/pages.ts", "new PagedRows("], test: "packages/appkit/tests/paged.test.tsx",
    example: example("Jump to a distant row", "column, NSButton, PagedRows, PagedTableView", `const source = new PagedRows({
  columns: [{ title: "Entry", width: 360 }], total: 1_000_000,
  read({ start, count }) {
    return Array.from({ length: count }, (_, i) => ({
      id: String(start + i), cells: ["Entry " + (start + i + 1)],
    }));
  },
});
const table = new PagedTableView(source, { layout: { grow: true } });
const last = new NSButton({
  title: "Last entry", onPress() { table.reveal(999_999).focus(); },
});
return column([last, table], { padding: 40, spacing: 8 });`,
      "Click Last entry to jump to Entry 1000000. The reader creates only the requested ranges."),
  },
  SummaryListView: {
    summary: "Display a two-line inbox with reusable cells, unread marks and a context menu tied to each row.",
    details: [
      "Each row is 80 points high. Pack up to 100,000 rows in 32 MiB. Increase `revision` whenever the text or order changes. Keep the same buffer and revision when only selection or marks change so AppKit can refresh visible cells in place.",
      "Use the arrow keys to select a row. Open its menu with Shift-F10 or VoiceOver’s Show Menu action. A context click can target a different row from the selection, so use the ID from `onAction`.",
    ],
    terms: ["inbox", "Mail", "two-line list", "row actions", "flags", "context menu", "Shift-F10"],
    fields: {
      revision: "Start with a positive safe integer. New bytes require a higher value. A lower revision is rejected.",
      data: "Pass `packSummaryRows(rows)`. The shared TypeScript binary prop is optional, but this native list requires a buffer even when the array is empty.",
      selection: "Selected positive row ID. On replacement, a missing key clears selection. Record user changes with `set({ selection })`.",
      marks: "Pass `packSummaryMarks` with the current unread or flagged rows. Every ID must exist in the snapshot.",
      label: "Accessible table name and column title. Defaults to Items.",
      actions: "Up to 128 context menu actions. The host checks each action against the targeted record and its current marks.",
      onSelect: "Receives the selected row ID. Clearing the selection does not emit an empty ID.",
      onAction: "Receives `{ id, action }` for the targeted row and menu item. The host rejects stale actions after a data revision.",
    },
    commands: {
      focus: "Move keyboard focus to the table. If it is awaiting its window, AppKit completes the request on attachment.",
      reveal: "Scroll a known row ID into view without selecting it. Unknown IDs have no effect.",
    },
    helpers: {
      packSummaryRows: "Encode display rows to UTF-8. Reject duplicate, nonpositive or unsafe IDs and oversized snapshots.",
      packSummaryMarks: "Encode the complete current mark list. Omit a row from this list to clear its status.",
    },
    records: {
      SummaryRow: {
        id: "Unique positive safe integer. Keep it stable when reordering records.",
        title: "Primary text in the cell.",
        subtitle: "Secondary line under the title.",
        detail: "Additional detail included in the accessible label.",
        trailing: "Trailing text such as a time or relative date.",
        group: "Group identifier used by `exceptGroup` to hide inapplicable actions.",
      },
      SummaryMark: {
        id: "ID of a record in this revision.",
        unread: "Draw an unread dot and announce unread status when true.",
        flag: "Optional flag color as a 24-bit RGB integer between `0` and `0xffffff`.",
      },
      SummaryAction: {
        id: "Nonempty identifier returned in `onAction`.",
        label: "Nonempty menu item title.",
        icon: "Optional SF Symbol name beside the menu item.",
        separatorBefore: "Add a separator when a matching earlier item is present.",
        ifUnread: "Show only for unread rows when true or read rows when false.",
        ifFlagged: "Show only for flagged rows when true or unflagged rows when false.",
        exceptGroup: "Hide the action on rows whose group equals this value.",
      },
    },
    related: ["NSTableView", "PagedTableView"], guide: ["Swap the Mail message list", "mail-appkit"],
    demo: ["Mail message list", "apps/mail/src/Mailboxes.tsx", "nativeComponent(summaryList)"], test: "packages/appkit/tests/summary-list.test.ts",
    example: example("Mark a message read", "column, packSummaryMarks, packSummaryRows, SummaryListView", `const list = new SummaryListView({
  revision: 1, label: "Inbox", layout: { grow: true },
  data: packSummaryRows([
    { id: 7, title: "Ari", subtitle: "Lunch on Thursday?" },
  ]),
  marks: packSummaryMarks([{ id: 7, unread: true }]),
  actions: [{ id: "read", label: "Mark read", ifUnread: true }],
  onSelect(selection) { list.set({ selection }); },
  onAction({ id, action }) {
    if (action === "read") list.set({ marks: packSummaryMarks([{ id, unread: false }]) });
  },
});
return column([list], { padding: 40 });`,
      "Open the row menu and choose Mark read. The unread dot disappears and that action stops applying."),
  },
};

function tableFields() {
  return {
    columnSpec: "Serialized column descriptions. The TypeScript constructor or source builds this string from `columns`.",
    rowHeight: "Height in points, from 12 through 1,024. Defaults to 28.",
    header: "Display column titles by default. Set `false` to hide the header.",
    alternating: "Alternate row backgrounds by default. Set `false` for a uniform background.",
    focusToken,
    revealToken: "Change this integer to repeat a scroll request for the same target. `reveal` increments it.",
    onActivate: "Receives the ID of the row the user double-clicked, provided that row is loaded.",
  };
}

function columnFields() {
  return {
    title: "Text displayed in the column header.",
    width: "Initial width in points. It must meet the minimum and cannot exceed 100,000.",
    minWidth: "Minimum column width, at least 1 point. Defaults to 24.",
    mono: "Use a monospaced system font for cell values.",
    secondary: "Use the secondary label color unless a value has its own color.",
    bold: "Use semibold type for this column.",
    colors: "Map exact cell strings to RGB integers. Emphasized selections use the system’s contrasting text color.",
  };
}
