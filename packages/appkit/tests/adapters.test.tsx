import { expect, test } from "bun:test";
import { batch, describeColumns, packRows, packRowEdits, table, NSTableView } from "@foreign-views/appkit";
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
