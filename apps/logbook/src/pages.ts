import {
  column, NSButton, NSDivider, NSImageView, NSSearchField, NSSpacer, NSSplitView, type NSStackView,
  NSTextField, NSTextView, PagedRows, PagedTableView, row,
} from "@foreign-views/appkit";
import { detail, sampleRow } from "./model";

const format = new Intl.NumberFormat("en-US").format;
const total = 1_000_000;
const palette = { Info: 0x62dbba, Error: 0xff767f, Warning: 0xffc86f, Debug: 0xa3baff };

export function browsePages(root: NSStackView, state: { index: number }, back: () => void) {
  const count = new NSTextField({ text: "Loading…", secondary: true, size: 12 });
  const line = new NSTextField({ text: "", size: 12, mono: true, secondary: true });
  const level = new NSTextField({ text: "", size: 12, weight: "bold", mono: true });
  const time = new NSTextField({ text: "", size: 12, secondary: true, mono: true });
  const title = new NSTextField({ text: "", size: 18, weight: "semibold", lines: 3 });
  const service = new NSTextField({ text: "", secondary: true });
  const details = new NSTextView({
    text: "", mono: true, size: 12, padding: 14, background: 0x1c1d21, layout: { grow: true, accessible: "Record data" },
  });
  let read = 0, requests = 0;
  function stats() {
    count.set({ text: format(read) + " rows read across " + format(requests) + " pages", color: undefined });
  }
  const source = new PagedRows({
    columns: [
      { title: "Line", width: 84, mono: true, secondary: true },
      { title: "Time", width: 116, mono: true, secondary: true },
      { title: "Level", width: 82, colors: palette, bold: true },
      { title: "Source", width: 98 },
      { title: "Message", width: 326, minWidth: 160 },
    ], total, pageSize: 256,
    read({ start, count }) {
      read += count;
      requests++;
      stats();
      return Array.from({ length: count }, (_, i) => {
        const { id, cells } = sampleRow(start + i);
        return { id, cells: [format(start + i + 1), ...cells] };
      });
    },
    onError() { count.set({ text: "Couldn’t load a page. Choose View → Retry.", color: palette.Error }); },
  });
  const table = new PagedTableView(source, {
    focusToken: 1, targetRow: state.index, rowHeight: 28,
    layout: { grow: true, minWidth: 380, accessible: "One million log entries" },
    onSelect(id) {
      const record = id ? sampleRow(Number(id) - 1) : undefined;
      if (record) state.index = Number(id) - 1;
      const cells = record?.cells;
      line.stringValue = record ? "Line " + format(Number(id)) : "";
      level.set({ text: cells ? cells[1].toUpperCase() : "", color: cells && palette[cells[1]] });
      time.stringValue = cells?.[0] ?? "";
      title.stringValue = cells?.[3] ?? "No selection";
      service.stringValue = cells?.[2] ?? "";
      details.replace(record ? detail(record) : "");
    },
  });
  const location = new NSSearchField({
    placeholder: "Go to line", value: "", layout: { width: 170, accessible: "Go to line" },
    onChange(value) { location.set({ value }); },
    onSubmit(text) {
      const n = Number(text.replaceAll(",", "").trim());
      if (!Number.isInteger(n) || n < 1 || n > total) {
        count.set({ text: "Enter a line number from 1 to 1,000,000.", color: palette.Warning });
        return;
      }
      jump(n);
    },
  });
  function jump(n: number) {
    stats();
    location.replace("");
    table.reveal(n - 1).focus();
  }
  const toolbar = row([
    new NSSpacer({ width: 64, grow: false }),
    new NSImageView({ icon: "text.book.closed.fill", size: 18, color: palette.Info }),
    new NSTextField({ text: "Logbook", weight: "bold", size: 15 }),
    new NSTextField({ text: "On demand", size: 12, secondary: true }),
    new NSSpacer(),
    new NSButton({ title: "Back to logs", symbol: "chevron.left", onPress: back }),
    location,
  ], { horizontalInset: 16, spacing: 11, layout: { height: 56 } });
  const navigator = row([
    new NSTextField({ text: "1,000,000 entries", weight: "semibold" }), new NSSpacer(),
    ...[1, 500_000, total].map((n,i) => new NSButton({ title: ["First", "Middle", "Last"][i], onPress: () => jump(n) })),
  ], { spacing: 6, horizontalInset: 14, layout: { height: 45 } });
  const reader = column([
    row([new NSImageView({ icon: "sidebar.right", size: 14 }),
      new NSTextField({ text: "Details", weight: "semibold", size: 13 }), new NSSpacer(), line],
      { horizontalInset: 18, spacing: 9, layout: { height: 45 } }),
    new NSDivider(),
    column([row([level, new NSSpacer(), time]), title, service], { spacing: 10, padding: 19 }),
    new NSDivider(), details,
  ], { background: 0x242629, layout: { minWidth: 264 } });
  root.setChildren([
    toolbar, new NSDivider(),
    new NSSplitView([column([navigator, new NSDivider(), table], { layout: { minWidth: 403 } }), reader],
      { position: 790, layout: { grow: true } }),
    new NSDivider(),
    row([count, new NSSpacer(), new NSTextField({ text: "↑ ↓  Navigate     ⌘L  Go to line", size: 11, secondary: true })],
      { horizontalInset: 16, layout: { height: 30 } }),
  ]);
  root.set({ menuBar: [
    { title: "File", items: [{ id: "back", title: "Back to Logs", shortcut: "shift+m", onPress: back }] },
    { title: "View", items: [
      { id: "line", title: "Go to Line", shortcut: "l", onPress: () => location.focus() },
      { id: "first", title: "First Entry", onPress: () => jump(1) },
      { id: "last", title: "Last Entry", onPress: () => jump(total) },
      { id: "retry", title: "Retry", shortcut: "r", onPress: () => table.retry() },
    ] },
  ] });
}
