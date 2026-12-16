import {
  batch, column, createHotState, onHotDispose, row, NSButton, NSDivider, NSImageView, NSSearchField, NSSegmentedControl,
  NSSpacer, NSSplitView, NSTableView, NSTextField, NSTextView, OpenFileButton, type MenuBar, type WindowOptions,
} from "@foreign-views/appkit";
import { browsePages } from "./pages";
import { detail, readLog, sample, type Level, type Log } from "./model";

export const windowOptions: WindowOptions = {
  title: "Logbook", width: 1150, height: 694, minWidth: 840, minHeight: 430,
  appearance: "dark", background: 0x222327, trafficLights: "inset",
};
const palette = { Info: 0x62dbba, Error: 0xff767f, Warning: 0xffc86f, Debug: 0xa3baff };
const panel = 0x242629;
const count = new Intl.NumberFormat("en-US");
const scopes = ["All", "Error", "Warning", "Info", "Debug"] as const;

export default function App(initial?: Log, load = readLog) {
  const state = createHotState("logbook/view", {
    file: undefined as Log | undefined, id: initial?.rows[5]?.id ?? initial?.rows[0]?.id ?? "6", query: "", scope: 0,
  }).value;
  const pages = createHotState("logbook/pages", { open: !initial && process.env.FOREIGN_VIEWS_LOGBOOK_PAGED === "1", index: 999_999 }).value;
  const root = column([]);
  let cancel: (() => void) | undefined;
  onHotDispose(() => cancel?.());
  function library() {
    pages.open = false;
    cancel = showLibrary(root, state, initial, load, paged);
  }
  function paged() {
    cancel?.();
    pages.open = true;
    browsePages(root, pages, library);
  }
  if (pages.open) paged();
  else library();
  return root;
}

function showLibrary(root: ReturnType<typeof column>, state: { file?: Log; id: string; query: string; scope: number },
                     initial: Log | undefined, load: typeof readLog, paged: () => void) {
  let log = state.file ?? initial ?? sample();
  let index = new Map(log.rows.map(row => [row.id, row]));
  const selected = index.get(state.id) ?? log.rows[0];
  const name = new NSTextField({ text: log.name, secondary: true, size: 12, truncate: true });
  const status = new NSTextField({ text: "", size: 12, secondary: true });
  const selection = new NSTextField({ text: "", size: 12, secondary: true, mono: true });
  const title = new NSTextField({ text: "", size: 18, weight: "semibold", lines: 3 });
  const source = new NSTextField({ text: "", size: 13, secondary: true });
  const badge = new NSTextField({ text: "", size: 12, weight: "bold", mono: true });
  const time = new NSTextField({ text: "", size: 12, mono: true, secondary: true });
  const reader = new NSTextView({
    text: "", mono: true, size: 12, padding: 14, background: 0x1c1d21, layout: { grow: true, accessible: "Record data" },
  });
  const table = new NSTableView({
    columns: [
      { title: "Time", width: 116, minWidth: 105, mono: true, secondary: true },
      { title: "Level", width: 82, minWidth: 72, colors: palette, bold: true },
      { title: "Source", width: 100, minWidth: 72 },
      { title: "Message", width: 350, minWidth: 132 },
    ],
    rows: log.rows, selection: selected?.id, rowHeight: 28, selectFirst: true,
    query: state.query, filterValue: state.scope ? scopes[state.scope] : undefined,
    filterColumn: 1, focusToken: 1, layout: { grow: true, minWidth: 380, accessible: "Log entries" },
    onSelect: show, onCount: showCount,
  });
  function showCount(n: number) {
    const total = log.rows.length;
    status.set({ color: undefined, text: (n === total ? "" : count.format(n) + " of ") +
      count.format(total) + (total === 1 ? " entry" : " entries") });
  }
  function show(id: string) {
    state.id = id;
    const record = index.get(id);
    const [stamp, level, service, message] = record?.cells ?? ["", "", "", "No selection"];
    badge.set({ text: level.toUpperCase(), color: palette[level as Level] });
    time.stringValue = stamp;
    title.stringValue = message;
    source.stringValue = service;
    reader.replace(record ? detail(record) : "");
    selection.stringValue = record ? "Line " + count.format(Number(id)) : "";
    table.set({ selection: record?.id });
  }
  const query = new NSSearchField({
    placeholder: "Search entries", value: state.query, layout: { width: 236, accessible: "Search entries" },
    onChange(value) { state.query = value; query.set({ value }); table.set({ query: value }); },
    onSubmit() { table.focus(); },
  });
  const filters = new NSSegmentedControl({
    labels: ["All", "Errors", "Warnings", "Info", "Debug"], selected: state.scope, layout: { accessible: "Filter by level" },
    onChange: selectScope,
  });
  function selectScope(selected: number) {
    if (state.scope === selected) return;
    state.scope = selected;
    filters.set({ selected });
    table.set({ filterValue: selected ? scopes[selected] : undefined });
    root.set({ menuBar: commands() });
  }
  function replace(next: Log, file = false) {
    batch(() => {
      table.replaceRows(next.rows);
      state.file = file ? next : undefined;
      state.query = "";
      state.scope = 0;
      root.set({ menuBar: commands() });
      log = next;
      index = new Map(log.rows.map(row => [row.id, row]));
      name.stringValue = log.name;
      query.replace("");
      filters.set({ selected: 0 });
      table.set({ query: "", filterValue: undefined });
      show(next.rows[0].id);
      table.reveal(next.rows[0].id).focus();
      showCount(log.rows.length);
    });
  }
  let ticket = 0;
  const open = new OpenFileButton({
    title: "Open…", symbol: "folder", layout: { help: "Open a UTF-8 log or JSON Lines file (⌘O)" },
    async onOpen(path) {
      const request = ++ticket;
      status.set({ text: "Reading log…", color: undefined });
      try {
        const next = await load(path);
        if (request === ticket) replace(next, true);
      } catch (err) {
        if (request === ticket) status.set({ color: palette.Error, text: err instanceof Error && !("code" in err)
          ? err.message : "Couldn’t open the selected file." });
      }
    },
  });
  function loadSample() { ticket++; replace(sample()); }
  function commands(): MenuBar {
    return [
      { title: "File", items: [
        { id: "open", title: "Open Log…", shortcut: "o", onPress: () => open.choose() },
        { id: "sample", title: "Load Sample", onPress: loadSample },
        { id: "pages", title: "Browse Million-Row Sample", shortcut: "shift+m", onPress: paged },
      ] },
      { title: "View", items: [
        { id: "find", title: "Search Entries", shortcut: "f", onPress: () => query.focus() },
        { id: "list", title: "Focus Log Entries", shortcut: "l", onPress: () => table.focus() },
        "separator",
        { title: "Filter by Level", items: scopes.map((title, i) => ({
          id: "level." + title, title, shortcut: String(i), checked: i === state.scope, onPress: () => selectScope(i),
        })) },
      ] },
    ];
  }
  const reset = new NSButton({
    title: "Sample", symbol: "arrow.counterclockwise", layout: { help: "Load 100,000 generated entries" },
    onPress: loadSample,
  });
  const toolbar = row([
    new NSSpacer({ width: 64, grow: false }),
    new NSImageView({ icon: "text.book.closed.fill", size: 18, color: palette.Info }),
    new NSTextField({ text: "Logbook", weight: "bold", size: 15 }),
    name, new NSSpacer(), reset, open, query,
  ], { horizontalInset: 16, spacing: 11, layout: { height: 56 } });
  const filterBar = row([filters, new NSSpacer()], { horizontalInset: 14, layout: { height: 45 } });
  const properties = column([
    row([badge, new NSSpacer(), time]), title, source,
  ], { spacing: 10, padding: 19 });
  const inspector = column([
    row([new NSImageView({ icon: "sidebar.right", size: 14 }),
      new NSTextField({ text: "Details", weight: "semibold", size: 13 }), new NSSpacer(), selection],
      { horizontalInset: 18, spacing: 9, layout: { height: 45 } }),
    new NSDivider(), properties, new NSDivider(), reader,
  ], { background: panel, layout: { minWidth: 264 } });
  showCount(log.rows.length);
  show(selected?.id ?? "");
  root.setChildren([
    toolbar, new NSDivider(),
    new NSSplitView([
      column([filterBar, new NSDivider(), table], { layout: { minWidth: 403 } }), inspector,
    ], { position: 790, layout: { grow: true } }),
    new NSDivider(),
    row([status, new NSSpacer(), new NSTextField({ text: "↑ ↓  Navigate     ⌘O  Open file", size: 11, secondary: true })],
      { horizontalInset: 16, layout: { height: 30 } }),
  ]);
  root.set({ menuBar: commands() });
  return () => { ticket++; };
}
