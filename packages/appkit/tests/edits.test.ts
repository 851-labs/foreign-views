import { expect, test } from "bun:test";
import { createViewRoot } from "@foreign-views/core";
import { batch, column, NSTableView, packRowEdits, packRows } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";

const columns = [{ title: "Record", width: 120 }];
const record = (id: string, value = id) => ({ id, cells: [value] });

test("the encoder rejects unsupported sizes before reading records", () => {
  for (const count of [0, 1.5, 65]) expect(() => packRows([], count)).toThrow(RangeError);
  expect(() => packRows(new Array(1_000_001), 1)).toThrow(RangeError);
});

test("an edit whose extra header would exceed 60 MiB falls back to a complete snapshot", () => {
  const table = new NSTableView({ columns, rows: [record("a")] });
  const errors: unknown[] = [];
  const root = createViewRoot(() => {}, error => errors.push(error));
  root.render(table);
  try {
    // A sparse edit adds an eight-byte base revision to the snapshot header.
    const capacity = 60 * 1024 * 1024;
    const room = capacity - packRows([record("a", "")], 1).length;
    batch(() => table.updateRows([record("a", "x".repeat(room))]));
    const snapshot = table.props.data!;
    expect(snapshot.length).toBe(capacity);
    expect(new DataView(snapshot.buffer, snapshot.byteOffset).getUint32(0, true)).toBe(1);
    expect(snapshot.at(-1)).toBe("x".charCodeAt(0));
    expect(root.tree.mounted.get(table.handle!)!.sent.nativeData).toBe(snapshot);
    const next = record("a", "short again");
    batch(() => table.updateRows([next]));
    expect(table.props.data).toEqual(packRowEdits([next], 1, 2));
    expect(errors).toEqual([]);
  } finally { root.unmount(); }
});

test("single edits have bounded cost and never repack unchanged rows", () => {
  const rows = Array.from({ length: 100_000 }, (_, i) => record(String(i)));
  const hits: string[] = [];
  const table = new NSTableView({ columns, rows, onSelect: id => hits.push(id) });
  const host = mount(table);
  try {
    const node = host.nodes("native")[0], edited = record("98765", "Łódź 👋");
    batch(() => table.updateRows([edited]));
    expect(table.props.data).toEqual(packRowEdits([edited], 1, 1));
    expect(host.packets[1].length).toBeLessThan(220);
    expect(table.handle).toBe(node.id);
    expect(host.packets).toHaveLength(2);
    batch(() => table.updateRows([edited]));
    expect(host.packets).toHaveLength(2);
    host.send(node, "native", '{"name":"onSelect","value":"98765"}', 1);
    host.send(node, "native", '{"name":"onSelect","value":"98765"}', 2);
    expect(hits).toEqual(["98765"]);
    expect(host.errors).toEqual([]);
  } finally { host.unmount(); }
});

test("a batch merges overlapping edits by key and remount restores a full snapshot", () => {
  const original = [record("a"), record("b"), record("c")];
  const table = new NSTableView({ columns, rows: original });
  const parent = column([table]);
  const host = mount(parent);
  try {
    const a = record("a", "Longer"), b = record("b", ""), c = record("c", "x");
    batch(() => {
      table.updateRows([record("a", "Oops"), b]);
      table.set({ query: "x" });
      table.updateRows([a]);
    });
    expect(host.packets).toHaveLength(2);
    expect(table.props.data).toEqual(packRowEdits([a, b], 1, 1));
    batch(() => table.updateRows([c]));
    expect(table.props.data).toEqual(packRowEdits([c], 1, 3));
    batch(() => parent.setChildren([]));
    batch(() => parent.setChildren([table]));
    expect(table.props.data).toEqual(packRows([a,b,c], 1));
    batch(() => {
      table.replaceRows(original.toReversed());
      table.updateRows([b]);
    });
    expect(table.props.data).toEqual(packRows([original[2], b, original[0]], 1));
    expect(host.errors).toEqual([]);
  } finally { host.unmount(); }
});

test("a rejected commit keeps edits until the next successful submit", () => {
  const table = new NSTableView({ columns, rows: [record("a"), record("b")] });
  const errors: unknown[] = [];
  let fail = false;
  const host = createViewRoot(() => { if (fail) throw Error("Rejected"); }, err => errors.push(err));
  try {
    host.render(table);
    const a = record("a","42"), b = record("b","43");
    fail = true;
    batch(() => table.updateRows([a]));
    expect(errors).toHaveLength(1);
    fail = false;
    batch(() => table.updateRows([b]));
    expect(table.props.data).toEqual(packRowEdits([a,b], 1, 1));
    expect(host.tree.mounted.get(table.handle!)!.sent.nativeData).toEqual(table.props.data);
    batch(() => table.updateRows([record("b")]));
    expect(table.props.data).toEqual(packRowEdits([record("b")], 1, 3));
  } finally { host.unmount(); }
});

test("invalid changes are atomic and caller mutation cannot alter future snapshots", () => {
  const original = record("a"), table = new NSTableView({ columns, rows: [original, record("b")] });
  original.cells[0] = "mutated";
  const before = table.props;
  expect(() => table.updateRows([record("a", "first"), record("missing")])).toThrow("Unknown");
  expect(() => table.updateRows([record("a"), record("a")])).toThrow("unique");
  expect(() => table.updateRows([{ id: "a", cells: [] }])).toThrow("cells");
  expect(() => table.updateRows([record("a", "\ud800")])).toThrow("UTF-8");
  expect(() => packRows([record("é"), record("e\u0301")], 1)).toThrow("NFC");
  expect(() => table.set({ data: new Uint8Array() } as any)).toThrow("updateRows");
  expect(() => packRowEdits([record("x")], 1, 0)).toThrow("revision");
  expect(() => packRowEdits([], 1, 1)).toThrow("row");
  expect(table.props).toBe(before);
  const b = record("b", "new");
  table.updateRows([b]);
  expect(table.props.data).toEqual(packRows([record("a"), b], 1));
});
