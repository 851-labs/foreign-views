import { expect, test } from "bun:test";
import { monitor } from "../src/inspect/monitor";
import { HostTree, Instance, type Input } from "../src/tree";
import { column, NSButton } from "@foreign-views/appkit";
import { createViewRoot, defineNativeView, ModuleView } from "@foreign-views/core";

function navigation() {
  const tree = new HostTree(() => {}, error => { throw error; });
  const actions: string[] = [];
  const root = new Instance(tree, "splitView", {});
  const toolbar = new Instance(tree, "toolbar", { title: "Music\nLibrary" });
  const sidebar = new Instance(tree, "sidebar", {
    onCollapsedChange: (collapsed: boolean) => actions.push("collapsed:" + collapsed),
  });
  const section = new Instance(tree, "sidebarSection", {
    label: "Favorites", onExpandedChange: (open: boolean) => actions.push("section:" + open),
  });
  const folder = new Instance(tree, "sidebarItem", {
    label: "Albums", onPress: () => actions.push("albums"),
    onExpandedChange: (open: boolean) => actions.push("folder:" + open),
  });
  const track = new Instance(tree, "sidebarItem", {
    label: "Draft", onPress() { throw Error("private handler detail"); },
  });
  folder.add(track, undefined, true);
  section.add(folder, undefined, true);
  sidebar.add(section, undefined, true);
  root.add(toolbar, undefined, true);
  root.add(sidebar, undefined, true);
  root.add(new Instance(tree, "splitPane", {}), undefined, true);
  tree.root.add(root);
  tree.flush();
  const host = {
    tree, renderer: "test",
    dispatch(batch: Input[]) {
      for (const event of batch) tree.mounted.get(event.id)?.dispatch(event);
      tree.flush();
    },
  };
  return { host, actions, toolbar, sidebar, section, folder, track };
}

test("sidebar disclosure, selection and collapse are independent inspector actions", () => {
  const { host, actions, toolbar, sidebar, section, folder, track } = navigation();
  const { query } = monitor(host, true, true);
  expect(query({ cmd: "node", id: toolbar.id })).toMatchObject({ label: "Music Library", actions: [] });
  expect(query({ cmd: "node", id: sidebar.id })).toMatchObject({ actions: ["toggle"] });
  expect(query({ cmd: "node", id: section.id })).toMatchObject({ label: "Favorites", actions: ["toggle"] });
  expect(query({ cmd: "node", id: folder.id })).toMatchObject({ label: "Albums", actions: ["press","toggle"] });
  expect(query({ cmd: "node", id: track.id })).toMatchObject({ actions: ["press"] });
  query({ cmd: "press", id: folder.id });
  query({ cmd: "toggle", id: folder.id, value: true });
  query({ cmd: "toggle", id: section.id, value: false });
  query({ cmd: "toggle", id: sidebar.id, value: true });
  expect(() => query({ cmd: "toggle", id: track.id, value: true })).toThrow("Unsupported action");
  expect(actions).toEqual(["albums", "folder:true", "section:false", "collapsed:true"]);
  expect(monitor(host, true, false).query({ cmd: "tree", search: "Albums" })).toMatchObject({ total: 0 });
});

test("inspector searches reject malformed input and handler failures preserve privacy and batch order", () => {
  const { host, track, folder, actions } = navigation();
  const { query } = monitor(host, true, true);
  for (const search of [true, "a".repeat(101)]) {
    expect(() => query({ cmd: "tree", search })).toThrow("at most 100 characters");
  }
  expect(query({ cmd: "tree", search: "a".repeat(100) })).toMatchObject({ total: 0 });
  expect(() => query({ cmd: "press", id: track.id })).toThrow(/^Action handler failed$/);
  expect(query({ cmd: "info" })).toMatchObject({ errors: 1 });
  expect(query({ cmd: "explain" })).toMatchObject({ batch: 1, bytes: 0, commits: [] });
  expect(query({ cmd: "press", id: folder.id })).toEqual({ ok: true });
  expect(actions).toEqual(["albums"]);
  const log = query({ cmd: "watch" });
  expect(log).toMatchObject({ info: { errors: 1 }, events: { count: 2 } });
  expect(JSON.stringify(log)).not.toContain("private handler detail");
});

test("an AppKit button can invoke a native command without exposing its arguments to the inspector", () => {
  const meter = new ModuleView(defineNativeView({
    name: "tests.reader@1", props: {}, events: {}, commands: { jump: "string" },
  }), {});
  const button = new NSButton({ title: "Next", onPress: () => meter.command("jump", "private chapter") });
  const root = createViewRoot(() => {});
  const inspector = monitor({ renderer: "appkit", tree: root.tree, dispatch: root.dispatch }, true, true);
  root.tree.onCommit = inspector.commit;
  try {
    root.render(column([meter, button]));
    expect(inspector.query({ cmd: "node", id: button.handle })).toMatchObject({ label: "Next", actions: ["press"] });
    expect(inspector.query({ cmd: "node", id: meter.handle })).toMatchObject({ label: undefined, actions: [] });
    expect(inspector.query({ cmd: "press", id: button.handle })).toEqual({ ok: true });
    const trace = inspector.query({ cmd: "explain" });
    expect(trace).toMatchObject({ commits: [{ changes: [{ op: "invoke", id: meter.handle, keys: [] }] }] });
    expect(JSON.stringify(trace)).not.toContain("private chapter");
  } finally { root.unmount(); }
});
