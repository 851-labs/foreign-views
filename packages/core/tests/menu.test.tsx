import { expect, test } from "bun:test";
import { batch, column, NSButton } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { createViewRoot, EventID, HostTree, Instance, type MenuBar } from "@foreign-views/core";
import { VStack } from "@foreign-views/swiftui/react";
import { mount as react } from "@foreign-views/react/testing";
import { VStack as SolidStack } from "@foreign-views/swiftui/solid";
import { mount as solid } from "@foreign-views/solid/testing";
import { detail } from "../src/inspect/elements";

const menu = (onPress: () => void, disabled = false): MenuBar => [{
  title: "File", items: [
    { title: "New Work", id: "new", shortcut: "n", onPress, disabled },
    "separator",
    { title: "Recent", items: [{ title: "Local file", id: "recent", shortcut: "shift+option+t", checked: true, onPress }] },
  ],
}];
const click = (node: Instance, generation = 1) => ({
  id: node.id, event: EventID.menuCommand, text: "new", number: generation,
});

test("a menu can belong only to a single top-level view and survives a rejected sibling", () => {
  let pressCount = 0, packets = 0;
  const errors: unknown[] = [];
  const tree = new HostTree(() => { packets++; }, error => errors.push(error));
  const menuBar = menu(() => { pressCount++; });
  const window = new Instance(tree, "vstack", { menuBar });
  const child = new Instance(tree, "vstack", {});
  window.add(child);
  tree.installRoot(window);
  const sibling = new Instance(tree, "vstack", { menuBar });
  expect(() => child.update({ menuBar })).toThrow("menuBar belongs on the window root");
  expect(() => window.add(sibling)).toThrow("menuBar belongs on the window root");
  expect(() => tree.installRoot(child)).toThrow("Cannot install this view root");
  expect(child.parent).toBe(window);
  expect(sibling.parent).toBeUndefined();

  tree.root.add(sibling);
  tree.flush();
  expect(errors).toHaveLength(1);
  expect(String(errors[0])).toContain("menuBar requires a single window root");
  expect(tree.mounted.has(sibling.id)).toBe(false);
  tree.root.remove(sibling);
  tree.flush();
  expect(packets).toBe(1);
  window.dispatch(click(window));
  expect(pressCount).toBe(1);
});

test("all three adapters send the same menu and keep callbacks and file names out of inspection", () => {
  const hits: string[] = [];
  const a = mount(column([], { menuBar: menu(() => hits.push("appkit")) }));
  const b = react(<VStack menuBar={menu(() => hits.push("react"))} />);
  const c = solid(() => SolidStack({ menuBar: menu(() => hits.push("solid")) }));
  try {
    let wire = "";
    for (const app of [a, b, c]) {
      const node = app.tree.root.children[0];
      wire ||= node.sent.menuBar as string;
      expect(node.sent.menuBar).toBe(wire);
      expect(wire).not.toContain("onPress");
      expect(JSON.stringify(detail(node, true))).not.toContain("Local file");
      expect(JSON.parse(wire).menus[0].items[2].items[0].modifiers).toBe(3);
      app.dispatch([click(node)]);
    }
    expect(hits).toEqual(["appkit","react","solid"]);
  } finally { a.unmount(); b.unmount(); c.unmount(); }
});

test("changing a handler sends zero bytes and stale menu generations are ignored", () => {
  const hits: string[] = [];
  const view = column([], { menuBar: menu(() => hits.push("initial")) });
  const app = mount(view);
  const root = app.tree.root.children[0];
  try {
    batch(() => view.set({ menuBar: menu(() => hits.push("new")) }));
    expect(app.packets.length).toBe(1);
    app.dispatch([click(root)]);
    batch(() => view.set({ menuBar: menu(() => hits.push("disabled"), true) }));
    app.dispatch([click(root), click(root, 2)]);
    batch(() => view.set({ menuBar: undefined }));
    expect(root.sent.menuBar).toBeUndefined();
    batch(() => view.set({ menuBar: menu(() => hits.push("fresh")) }));
    app.dispatch([click(root), click(root, 3)]);
    expect(hits).toEqual(["new", "fresh"]);
    app.unmount();
    root.dispatch(click(root, 3));
    expect(hits).toHaveLength(2);
  } finally { app.unmount(); }
});

test("rejected state retains the accepted menu actions and a retry commits the new generation", () => {
  const hits: string[] = [];
  const view = column([], { menuBar: menu(() => hits.push("old")) });
  let reject = false;
  const app = createViewRoot(() => { if (reject) throw Error("rejected"); }, () => {});
  app.render(view);
  try {
    const node = app.tree.root.children[0];
    reject = true;
    batch(() => view.set({ menuBar: [{ title: "View", items: [{ title: "New", id: "new", onPress: () => hits.push("current") }] }] }));
    node.dispatch(click(node));
    reject = false;
    app.tree.flush();
    node.dispatch(click(node));
    node.dispatch(click(node, 2));
    expect(hits).toEqual(["old","current"]);
  } finally { app.unmount(); }
});

test("malformed and nested menus fail before changing an existing native tree", () => {
  const old = new NSButton({ title: "Existing" });
  const root = column([old]);
  const app = mount(root);
  try {
    const item = { title: "New", id: "new", onPress() {} };
    const group = { title: "File", items: [item] };
    for (const shortcut of ["q", "w", "z", "shift+z", "x", "c", "v", "a", "m", "F", "alt+p", "shift+shift+r", "a+b"]) {
      expect(() => root.set({ menuBar: [{ ...group, items: [{ ...item, shortcut }] }] })).toThrow();
    }
    expect(() => root.set({ menuBar: [{ ...group, items: [item, item] }] })).toThrow("unique");
    expect(() => root.set({ menuBar: [{ ...group, title: "Edit" }] })).toThrow("system");
    expect(() => root.set({ menuBar: [{ ...group, items: [
      { ...item, shortcut: "shift+option+t" }, { ...item, id: "open", shortcut: "option+shift+t" },
    ] }] })).toThrow("duplicate");
    expect(() => root.setChildren([column([], { menuBar: [group] })])).toThrow("root");
    expect(() => old.set({ menuBar: [group] })).toThrow("root");
    expect(app.packets).toHaveLength(1);
    expect(root.children[0]).toBe(old);
  } finally { app.unmount(); }
});
