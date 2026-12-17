import { expect, test } from "bun:test";
import {
  batch, column, row, NSButton, NSDivider, NSImageView, NSSearchField, NSSpacer, NSSplitView,
  NSTableView, NSTextField, OpenFileButton, packRows, SplitPane, SplitView,
} from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { event } from "@foreign-views/core/testing";
import { signal } from "@foreign-views/core";
import { changes } from "../../core/src/inspect/changes";

test("native layout can bind a real control without repacking module data", () => {
  const disabled = signal(false), opacity = signal(1);
  const button = new NSButton({ title: "Save", layout: { bindProps: { disabled, opacity } } });
  const ui = mount(button);
  try {
    batch(() => { disabled.set(true); opacity.set(0.2); });
    expect(changes(ui.packets[1])).toEqual([{ id: button.handle!, op: "patch", keys: ["disabled", "opacity"] }]);
    expect(() => button.set({ layout: { disabled: false, bindProps: { disabled } } })).toThrow("Two writers");
    batch(() => button.set({ layout: { disabled: false } }));
    expect(ui.nodes("native")[0].sent.opacity).toBeUndefined();
    batch(() => opacity.set(0.6));
    expect(ui.packets).toHaveLength(3);
  } finally { ui.unmount(); }
});

test("plain TypeScript controls retain handles, batch callbacks and skip no-ops", () => {
  const result = new NSTextField({ text: "0" });
  const button = new NSButton({ title: "Add", onPress() {
    result.stringValue = "1";
    result.stringValue = "2";
    button.set({ title: "Again" });
  } });
  const pair = row([button, result]);
  const view = mount(pair);
  try {
    const handle = result.handle!;
    const node = view.tree.mounted.get(button.handle!)!;
    view.send(node, "native", '{"name":"onPress"}');
    expect(view.packets).toHaveLength(2);
    expect(view.commits[1].commands).toBe(2);
    expect(result.stringValue).toBe("2");
    batch(() => { result.stringValue = "2"; button.set({ onPress: () => {} }); });
    expect(view.packets).toHaveLength(2);
    batch(() => pair.setChildren([result, button]));
    expect(changes(view.packets[2])).toEqual([{ id: pair.handle!, op: "splice", keys: [] }]);
    expect(result.handle).toBe(handle);
    batch(() => pair.setChildren([result]));
    expect(button.handle).toBeUndefined();
    batch(() => pair.setChildren([result,button]));
    expect(button.handle).not.toBe(node.id);
    expect(view.errors).toEqual([]);
  } finally { view.unmount(); }
  expect(pair.handle).toBeUndefined();
  expect(result.handle).toBeUndefined();
});

test("ownership and input checks reject cycles or duplicates before changing a mounted stack", () => {
  const child = new NSSearchField();
  const inner = column([child]);
  const root = row([inner]);
  const host = mount(root);
  try {
    expect(() => root.setChildren([inner,inner])).toThrow("twice");
    expect(() => inner.setChildren([root])).toThrow("ancestor");
    expect(() => row([child])).toThrow("Detach");
    expect(() => inner.setChildren([new NSTextField({ text: "Invalid", layout: { width: -2 } })])).toThrow("layout");
    expect(inner.children).toEqual([child]);
    expect(() => mount(root)).toThrow("mounted");
    expect(host.packets).toHaveLength(1);
  } finally { host.unmount(); }
});

test("detaching a subtree cancels pending inputs in the same event batch", () => {
  let calls = 0;
  const child = new NSButton({ title: "Send", onPress: () => { calls++; } });
  const clear = new NSButton({ title: "Clear", onPress: () => { container.setChildren([]); } });
  const container = column([clear, row([child])]);
  const host = mount(container);
  try {
    host.dispatch([clear, child].map(button =>
      event(host.tree.mounted.get(button.handle!)!, "native", '{"name":"onPress"}')));
    expect(calls).toBe(0);
    expect(host.errors).toEqual([]);
  } finally { host.unmount(); }
});

test("binary data is stable across selection and filters, stale record events are discarded", () => {
  const input = [{ id: "old", cells: ["Łódź"] }];
  const received: string[] = [];
  const table = new NSTableView({ columns: [{ title: "Location", width: 130 }], rows: input,
    onSelect: id => received.push(id) });
  const host = mount(table);
  try {
    const node = host.nodes("native")[0];
    batch(() => table.set({ query: "ł" }).reveal("old").focus());
    expect(JSON.parse(String(node.sent.nativeConfig))).toMatchObject({ query: "ł", selection: "old", focusToken: 1 });
    expect(changes(host.packets[1])).toEqual([{ id: node.id, op: "patch", keys: ["nativeConfig"] }]);
    batch(() => table.replaceRows([{ id: "new", cells: ["Kyoto"] }]));
    expect(changes(host.packets[2])[0].keys).toContain("nativeData");
    host.send(node, "native", '{"name":"onSelect","value":"old"}', 1);
    host.send(node, "native", '{"name":"onSelect","value":"new"}', 2);
    expect(received).toEqual(["new"]);
    expect(() => table.replaceRows([...input, ...input])).toThrow("unique");
    expect(() => packRows(input, 3)).toThrow("cells");
    expect(() => packRows([{ id: "a", cells: ["\ud800"] }], 1)).toThrow("UTF-8");
    expect(() => packRows([{ id: "", cells: [] }], 1)).toThrow("id");
    expect(table.props.revision).toBe(2);
    expect(host.errors).toEqual([]);
  } finally { host.unmount(); }
});

test("a file command targets its mounted button and moves focus only after a choice", () => {
  const search = new NSSearchField();
  const open = new OpenFileButton({ title: "Open", onOpen(path) { search.replace(path).focus(); } });
  const icon = new NSImageView({ icon: "doc", color: 0x446688 });
  const gap = new NSSpacer();
  const divider = new NSDivider(true);
  const split = new NSSplitView([row([icon, gap, open, divider]), search], { position: 160 });
  const app = mount(new SplitView([new SplitPane([split])]));
  try {
    const node = (view: { handle?: number }) => app.tree.mounted.get(view.handle!)!;
    const config = (view: { handle?: number }) => JSON.parse(String(node(view).sent.nativeConfig));
    expect(config(split).position).toBe(160);
    expect(node(gap).sent.grow).toBe(true);
    expect(config(icon)).toEqual({ icon: "doc", color: 0x446688 });
    expect(config(divider).vertical).toBe(true);
    batch(() => open.choose());
    expect(changes(app.packets[1])).toEqual([{ id: open.handle!, op: "invoke", keys: [] }]);
    expect(config(search)).toEqual({});
    app.send(node(open), "native", JSON.stringify({ name: "onOpen", value: "/notes/a.txt" }));
    expect(config(search)).toMatchObject({ value: "/notes/a.txt", focusToken: 1, reset: 1 });
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
  expect(() => open.choose()).toThrow("mounted");
});

test("native accessibility visibility is independent of layout and module configuration", () => {
  const label = new NSTextField({text: "Hue", layout: {accessibilityHidden:true}});
  const controls = column([label], { accessibilityGroup: true, layout: {accessible:"Start color"} });
  const tree = mount(controls);
  try {
    const group = tree.tree.mounted.get(controls.handle!)!;
    expect(group.sent.accessible).toBe("Start color");
    expect(JSON.parse(group.sent.nativeConfig as string).accessibilityGroup).toBe(true);
    batch(() => label.set({ layout:{} }));
    expect(changes(tree.packets[1])).toEqual([{id:label.handle!,op:"patch",keys:["accessibilityHidden"]}]);
    expect(() => label.set({layout: {accessibilityHidden: 1 as any}})).toThrow("Invalid native layout");
  } finally { tree.unmount(); }
});
