import { expect, test } from "bun:test";
import { createElement } from "react";
import { createRoot } from "@foreign-views/react";
import { Button, TextField, VStack } from "@foreign-views/swiftui/react";
import { EventID } from "@foreign-views/core";
import type { Dashboard, Detail, Info, Page } from "@foreign-views/core/inspect/client";
import { monitor } from "../../../packages/core/src/inspect/monitor";
import Inspector from "../src/App";
import { visibleRows } from "../src/Hierarchy";
import { nameOf, pageSize, type Client } from "../src/model";
import { mount } from "@foreign-views/react/testing";

async function until(ready: () => boolean) {
  const end = performance.now() + 1500;
  while (!ready() && performance.now() < end) await Bun.sleep(2);
  expect(ready()).toBeTrue();
}

// Feed a real mounted app's commits through the inspector without opening a
// window or discovering any of the developer's running processes.
function fixture() {
  const other = createRoot(() => {});
  const stats = monitor({ ...other, renderer: "react", title: "Sample" }, false, true);
  other.tree.onCommit = stats.commit;
  other.render(createElement(VStack, { background: 0xaaccff },
    createElement(TextField, { label: "Search", value: "private query", onChange: () => {} }),
    createElement(Button, { label: "Reset", disabled: true, onPress: () => {} })));
  const box = other.tree.root.children[0], [field, button] = box.children;
  stats.frame(0.25);
  stats.events([{ id: field.id, text: "private query", event: EventID.text, number: 0 }], 1.5);
  const app = stats.query({ cmd: "info" }) as Info;
  const targets = [app, { ...app, pid: app.pid + 1, title: "Another", renderer: "solid" }];
  const watches: number[] = [];
  const source: Client = {
    discover: async () => targets,
    watch: async pid => {
      watches.push(pid);
      const data = stats.query({ cmd: "watch" }) as Dashboard;
      return { ...data, info: { ...data.info, pid } };
    },
    tree: async (_, offset, search) => stats.query({ cmd: "tree", offset, search, limit: pageSize }) as Page,
    node: async (_, id) => stats.query({ cmd: "node", id }) as Detail,
  };
  const start = () => mount(createElement(Inspector, { source }));
  return { other, targets, source, watches, start, box, field, button };
}

test("native viewer discovers apps, pauses, manually refreshes and switches processes", async () => {
  const f = fixture();
  let online = false;
  f.source.discover = async () => online ? f.targets : [];
  const ui = f.start();
  try {
    await until(() => ui.labels().includes("FOREIGN_VIEWS_INSPECT=1 bun run dev lumen"));
    online = true;
    ui.send("Refresh", "press");
    await until(() => ui.labels().includes("[redacted]"));
    expect(ui.labels()).toContain("250 µs");
    expect(ui.labels()).toContain("1.5 ms");
    expect(ui.nodes("menu")[0].props.label).toBe(nameOf(f.targets[0]));
    ui.send("Pause", "press");
    expect(ui.labels()).toContain("Paused");
    const before = f.watches.length;
    ui.send("Refresh", "press");
    await until(() => f.watches.length === before + 1);
    expect(ui.labels()).toContain("Paused");
    ui.send(nameOf(f.targets[1]), "press");
    await until(() => f.watches.at(-1) === f.targets[1].pid && ui.labels().includes("[redacted]"));
    ui.send("Resume", "press");
    expect(ui.labels()).toContain("Live");
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); f.other.unmount(); }
});

test("hierarchy, changes and events share a selection and preserve redaction", async () => {
  const { start, other, field, button, box } = fixture();
  const ui = start();
  try {
    await until(() => ui.labels().includes("[redacted]"));
    ui.send("Collapse view #" + box.id, "press");
    await until(() => ui.labels().includes("#AACCFF"));
    expect(ui.labels()).not.toContain("TextField");
    ui.send("Inspect text event on #" + field.id, "press");
    await until(() => ui.labels().includes("[redacted]"));
    expect(ui.control("Inspect TextField #" + field.id).props.selected).toBeTrue();
    ui.send("Inspect Button #" + button.id, "press");
    await until(() => ui.labels().includes("Disabled"));
    ui.send("Inspect text event on #" + field.id, "press");
    await until(() => ui.labels().includes("[redacted]"));
    expect(ui.labels()).not.toContain("private query");
    ui.send("Inspect parent #" + box.id, "press");
    await until(() => ui.labels().includes("#AACCFF"));
    ui.send("Inspect create #" + button.id + " in commit 1", "press");
    await until(() => ui.labels().includes("Disabled"));
    ui.send("Collapse commit 1", "press");
    expect(ui.labels()).not.toContain("create");
    ui.send("Expand commit 1", "press");
    ui.send("Type, #ID, @x,y or label", "text", "search");
    ui.send("Type, #ID, @x,y or label", "submit");
    await until(() => ui.labels().includes("1 found") && ui.labels().includes("[redacted]"));
    ui.send("Clear filter", "press");
    await until(() => ui.labels().includes("1–3 of 3"));
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); other.unmount(); }
});

test("a stale node response cannot replace a later user selection", async () => {
  const { source, start, other, field, button } = fixture();
  const late = Promise.withResolvers<Detail>();
  const node = source.node;
  source.node = (pid, id) => id === field.id ? late.promise : node(pid, id);
  const ui = start();
  try {
    await until(() => ui.labels().includes("Button"));
    ui.send("Inspect Button #" + button.id, "press");
    await until(() => ui.labels().includes("Disabled"));
    late.resolve(await node(process.pid, field.id));
    await Bun.sleep(5);
    expect(ui.labels()).not.toContain("[redacted]");
    expect(ui.labels()).toContain("Disabled");
    other.render(null);
    ui.send("Refresh", "press");
    await until(() => ui.labels().some(t => String(t).includes("may have unmounted")));
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); other.unmount(); }
});

test("partial branches spanning multiple pages stay navigable", async () => {
  const { other, source, box } = fixture();
  try {
    const full = await source.tree(process.pid, 0, "");
    const closed = new Set([box.id]);
    expect(visibleRows(full, 0, "", closed)).toHaveLength(1);
    expect(visibleRows({ ...full, total: 200 }, 0, "", closed)).toHaveLength(3);
    expect(visibleRows(full, 0, "search", closed)).toHaveLength(3);
  } finally { other.unmount(); }
});

test("a large view tree stays windowed and returns to the first page when it shrinks", async () => {
  const { other, start } = fixture();
  const render = (n: number) => other.render(createElement(VStack, { spacing: 5 },
    Array.from({ length: n }, (_, i) => createElement(Button, { key: i, label: "Row " + i, onPress() {} }))));
  render(pageSize * 2);
  const ui = start();
  try {
    const total = 1 + 2 * pageSize;
    await until(() => ui.labels().includes("1–" + pageSize + " of " + total));
    const tree = ui.nodes("list").find(n => n.props.itemCount === pageSize)!;
    expect(tree.children.length).toBeLessThanOrEqual(64);
    ui.send("Next page", "press");
    await until(() => ui.labels().includes((pageSize + 1) + "–" + (2 * pageSize) + " of " + total));
    ui.send("Next page", "press");
    await until(() => ui.labels().includes(total + "–" + total + " of " + total));
    expect(ui.control("Next page").props.disabled).toBeTrue();
    render(2);
    ui.send("Refresh", "press");
    await until(() => ui.labels().includes("1–3 of 3"));
    expect(ui.control("Previous page").props.disabled).toBeTrue();
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); other.unmount(); }
});
