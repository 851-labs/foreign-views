import { expect, test } from "bun:test";
import { batch, NSSegmentedControl, segments, describeColumns, packRows, packRowEdits, table, NSTableView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { createSignal } from "@foreign-views/solid/client";

test("AppKit table uses one wire contract from TypeScript, React and Solid", () => {
  const ReactTable = reactView(table), SolidTable = solidView(table);
  const rows = [{ id: "42", cells: ["Answer"] }];
  const columns = [{ title: "Name", width: 120 }];
  const clicks: string[] = [];
  const onSelect = (id: string) => { clicks.push(id); };
  const props = { data: packRows(rows, 1), revision: 1, columnSpec: describeColumns(columns), onSelect };
  const direct = new NSTableView({ rows, columns, onSelect });
  const [current, change] = createSignal(props);
  const a = mount(direct);
  const b = react(<ReactTable {...props} />);
  const c = solid(() => SolidTable({ ...props, get data() { return current().data; },
    get revision() { return current().revision; } }));
  try {
    expect(a.packets).toEqual(b.packets);
    expect(b.packets).toEqual(c.packets);
    for (const host of [a,b,c]) {
      host.send(host.nodes("native")[0], "native", '{"name":"onSelect","value":"42"}', 1);
      expect(host.errors).toEqual([]);
    }
    expect(clicks).toEqual(["42","42","42"]);
    const updated = [{ id: "42", cells: ["New answer"] }];
    const next = { ...props, data: packRowEdits(updated, 1, 1), revision: 2 };
    batch(() => direct.updateRows(updated));
    b.render(<ReactTable {...next} />);
    change(next);
    expect(a.packets).toHaveLength(2);
    expect(a.packets).toEqual(b.packets);
    expect(b.packets).toEqual(c.packets);
    for (const host of [a,b,c]) {
      host.send(host.nodes("native")[0], "native", '{"name":"onSelect","value":"stale"}', 1);
      host.send(host.nodes("native")[0], "native", '{"name":"onSelect","value":"fresh"}', 2);
      expect(host.errors).toEqual([]);
    }
    expect(clicks.slice(3)).toEqual(["fresh","fresh","fresh"]);
  } finally { for (const host of [a,b,c]) host.unmount(); }
});

test("segment labels and indices stay together in TypeScript, React and Solid", () => {
  const ReactSegments = reactView(segments), SolidSegments = solidView(segments);
  const changes: number[] = [];
  const onChange = (index: number) => { changes.push(index); };
  const labels = ["Day", "Nuit 🌙"];
  const first = { labels: [...labels], selected: 1, revision: 1, onChange };
  const direct = new NSSegmentedControl({ labels, selected: 1, onChange });
  labels.reverse();
  expect(direct.props.labels).toEqual(first.labels);
  const [props, replace] = createSignal(first);
  const a = mount(direct);
  const b = react(<ReactSegments {...first} />);
  const c = solid(() => SolidSegments({ get labels() { return props().labels; },
    get selected() { return props().selected; }, get revision() { return props().revision; }, onChange }));
  const handle = direct.handle;
  try {
    expect(() => direct.set({ labels: ["Only"] })).toThrow("selection");
    expect(() => direct.set({ selected: -1 })).toThrow("selection");
    expect(() => direct.set({ labels: Array(65).fill("Item") })).toThrow("selection");
    expect(() => direct.set({ labels: ["Row", "\ud800"] })).toThrow("well-formed");
    batch(() => direct.set({ labels: first.labels.slice() }));
    expect(a.packets).toHaveLength(1);
    expect(direct.props.revision).toBe(1);
    expect(JSON.parse(a.nodes("native")[0].props.nativeConfig as string).labels).toEqual(first.labels);
    const next = { ...first, labels: ["Nuit 🌙", 'Deep "blue"', "Day"], selected: 2, revision: 2 };
    batch(() => direct.set({ labels: next.labels, selected: 2 }));
    b.render(<ReactSegments {...next} />);
    replace(next);
    expect(a.packets).toHaveLength(2);
    expect(a.packets).toEqual(b.packets);
    expect(b.packets).toEqual(c.packets);
    for (const host of [a,b,c]) {
      const node = host.nodes("native")[0];
      host.send(node, "native", '{"name":"onChange","value":1}', 1);
      host.send(node, "native", '{"name":"onChange","value":0}', 2);
      expect(host.errors).toEqual([]);
    }
    expect(changes).toEqual([0,0,0]);
    batch(() => direct.set({ selected: 0 }));
    expect(direct.props.revision).toBe(2);
    expect(direct.handle).toBe(handle);
  } finally { for (const host of [a,b,c]) host.unmount(); }
});
