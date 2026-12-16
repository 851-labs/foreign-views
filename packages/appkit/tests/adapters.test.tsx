import { expect, test } from "bun:test";
import { describeColumns, packRows, table, NSTableView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";

test("AppKit table uses one wire contract from TypeScript, React and Solid", () => {
  const ReactTable = reactView(table), SolidTable = solidView(table);
  const rows = [{ id: "42", cells: ["Answer"] }];
  const columns = [{ title: "Name", width: 120 }];
  const clicks: string[] = [];
  const onSelect = (id: string) => { clicks.push(id); };
  const props = { data: packRows(rows, 1), revision: 1, columnSpec: describeColumns(columns), onSelect };
  const a = mount(new NSTableView({ rows, columns, onSelect }));
  const b = react(<ReactTable {...props} />);
  const c = solid(() => SolidTable(props));
  try {
    expect(a.packets).toEqual(b.packets);
    expect(b.packets).toEqual(c.packets);
    for (const host of [a,b,c]) {
      host.send(host.nodes("native")[0], "native", '{"name":"onSelect","value":"42"}', 1);
      expect(host.errors).toEqual([]);
    }
    expect(clicks).toEqual(["42","42","42"]);
  } finally { for (const host of [a,b,c]) host.unmount(); }
});
