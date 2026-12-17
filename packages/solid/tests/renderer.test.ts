import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { event } from "@foreign-views/core/testing";
import { createComponent, createRoot } from "@foreign-views/solid";
import { Button, List, Slider, Text, TextField, Toggle, VStack, WebView } from "@foreign-views/swiftui/solid";
import { MetalView } from "@foreign-views/metal/solid";
import { batch, createSignal, onCleanup } from "@foreign-views/solid/client";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount } from "@foreign-views/solid/testing";

const { app: fixture } = await compileSolid<typeof import("./fixtures/Renderer")>(
  resolve(import.meta.dir, "fixtures/Renderer.tsx"),
);

test("Solid TSX keeps component owners and refs, batches updates and disposes conditional controls", () => {
  const scene = fixture.scene();
  const app = mount(() => createComponent(scene.App, {}));
  const stack = app.tree.root.children[0];
  const [title, button, scroll] = stack.children;
  expect(scene.title()).toBe(title);
  expect(title.sent.text).toBe("Count 0");
  expect(button.sent.label).toBe("Add 0");
  expect(scroll.children[0].children[0].sent.text).toBe("row a");
  app.dispatch([event(button, "press")]);
  expect(app.commits).toHaveLength(2);
  expect(app.commits[1]).toMatchObject({ commands: 3, properties: 3 });
  expect(title.sent.text).toBe("Count 1");
  expect(button.sent.label).toBe("Add 1");
  expect(stack.sent.spacing).toBe(1);
  batch(() => {
    scene.setCount(12);
    scene.setStyle("color", 0x7799ff);
    scene.setStyle("visible", false);
  });
  expect(app.commits).toHaveLength(3);
  expect(title.sent).toMatchObject({ text: "Count 12", color: 0x7799ff });
  expect(stack.children).toHaveLength(2);
  expect(stack.children[1]).toBe(scroll);
  app.dispatch([event(button, "press")]);
  expect(title.sent.text).toBe("Count 12");
  scene.setStyle("visible", true);
  expect(stack.children[1].id).not.toBe(button.id);
  expect(scene.log.filter(s => s === "App")).toHaveLength(1);
  expect(scene.log.filter(s => s.startsWith("effect"))).toEqual(["effect 0", "effect 1", "effect 12"]);
  app.unmount();
  const count = app.commits.length;
  scene.setCount(99);
  expect(scene.log.filter(s => s === "disposed")).toHaveLength(1);
  expect(scene.log).not.toContain("effect 99");
  expect(app.commits).toHaveLength(count);
  expect(app.tree.mounted.size).toBe(1);
  expect(app.errors).toEqual([]);
});

test("Solid For reorders by identity with one splice and cleans up removed subtrees", () => {
  const scene = fixture.scene();
  const app = mount(() => createComponent(scene.App, {}));
  const parent = app.tree.root.children[0].children[2];
  const [a, b, c, d, e] = parent.children;
  scene.setItems(["a", "d", "c", "b", "e"]);
  expect(parent.children.map(x => x.id)).toEqual([a.id, d.id, c.id, b.id, e.id]);
  expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 0, bytes: 37 });
  expect(app.packets.at(-1)![8]).toBe(3);
  scene.setItems(["d", "b"]);
  expect(parent.children.map(x => x.id)).toEqual([d.id, b.id]);
  expect(app.tree.mounted.has(a.children[0].id)).toBeFalse();
  expect(scene.log.filter(s => s.startsWith("clean")).sort()).toEqual(["clean a", "clean c", "clean e"]);
  scene.setItems(["b", "c", "d"]);
  expect(parent.children[1].id).not.toBe(c.id);
  app.unmount();
  expect(scene.log.filter(s => s.startsWith("clean"))).toHaveLength(6);
  expect(app.errors).toEqual([]);
});

test("Solid List windows, moves and replaces keyed data without remounting retained rows", () => {
  const data = fixture.catalog();
  const app = mount(() => createComponent(data.App, {}));
  const list = app.tree.root.children[0];
  expect(list.sent).toMatchObject({ first: 0, itemCount: 200, rowHeight: 24, fill: true });
  expect(list.children).toHaveLength(64);
  const row = list.children[60];
  app.dispatch([event(list, "range", 59, 8)]);
  expect(list.children).toHaveLength(8);
  expect(list.children[1]).toBe(row);
  expect(data.disposed.size).toBe(59);
  data.setItems(items => {
    const result = items.slice();
    result[60] = items[61];
    result[61] = { id: 60, name: "updated" };
    return result;
  });
  expect(list.children[2]).toBe(row);
  expect(row.sent.text).toBe("61 updated");
  expect(data.disposed.has(60)).toBeFalse();
  data.setWindowed(false);
  expect(list.children).toHaveLength(200);
  expect(list.sent.first).toBeUndefined();
  expect(list.children[61]).toBe(row);
  data.setWindowed(true);
  data.setItems(items => items.slice(0, 3));
  expect(list.sent.first).toBe(0);
  expect(list.children.map(x => x.sent.text)).toEqual(["0 R0", "1 R1", "2 R2"]);
  expect(app.tree.mounted.size).toBe(5);
  app.unmount();
  expect(data.disposed.size).toBe(200);
  expect(app.errors).toEqual([]);
});

test("Solid accepts edits without an echo, corrects rejected edits and flushes before Return", () => {
  const [value, setValue] = createSignal("");
  const submitted: string[] = [];
  const app = mount(() => [
    TextField({
      label: "Letters", get value() { return value(); },
      onChange: text => setValue(text.replace(/\d/g, "")),
      get onSubmit() { const current = value(); return () => { submitted.push(current); }; },
    }),
    Slider({ value: 0.5, label: "Locked", onChange() {} }),
    Toggle({ value: true, label: "Enabled", onChange() {} }),
  ]);
  const [field, slider, toggle] = app.tree.root.children;
  app.dispatch([event(field, "text", "Ada"), event(field, "submit")]);
  expect(submitted).toEqual(["Ada"]);
  expect(app.commits).toHaveLength(1);
  app.dispatch([event(field, "text", "Ada9")]);
  expect(field.sent.text).toBe("Ada");
  expect(app.commits[1]).toMatchObject({ commands: 1, properties: 1, bytes: 22 });
  app.dispatch([event(slider, "slider", 0.7), event(toggle, "toggle", 0)]);
  expect(app.commits[2]).toMatchObject({ commands: 2, properties: 2 });
  expect(slider.sent.value).toBe(0.5);
  expect(toggle.sent.checked).toBeTrue();
  expect(app.errors).toEqual([]);
  app.unmount();
});

test("Solid updates only the changed label and swaps a handler without a native packet", () => {
  const [value, setValue] = createSignal("95.6");
  const [version, setVersion] = createSignal(0);
  const log: number[] = [];
  let reads = 0;
  const app = mount(() => VStack({
    get children() {
      return [
        ...Array.from({ length: 1000 }, (_, i) => Text({ get children() { reads++; return i; } })),
        Button({
          label: "Change",
          get onPress() { const n = version(); return () => { log.push(n); setValue("95.7"); }; },
        }),
        Text({ size: 17, digits: true, get children() { return value(); } }),
      ];
    },
  }));
  const stack = app.tree.root.children[0];
  const button = stack.children[1000];
  setVersion(2);
  expect(app.commits).toHaveLength(1);
  app.dispatch([event(button, "press")]);
  expect(app.commits[1]).toMatchObject({ commands: 1, properties: 1, bytes: 23, nodes: 1003 });
  expect(stack.children[1001].sent.text).toBe("95.7");
  expect(reads).toBe(1000);
  app.unmount();
  app.dispatch([event(button, "press")]);
  expect(log).toEqual([2]);
  expect(app.errors).toEqual([]);
});

test("Solid batches related props, keeps resources and forwards native surface events", () => {
  const [index, select] = createSignal(0);
  const [tint, setTint] = createSignal<number>();
  const messages: string[] = [];
  const app = mount(() => [
    Slider({
      label: "Position", onChange() {},
      get min() { return index(); }, get max() { return index() + 1; },
      get value() { return index() + 0.5; },
    }),
    WebView({
      html: "<p>Chart</p>", interactive: true, get payload() { return String(index()); },
      get tint() { return tint(); }, onMessage: s => { messages.push(s); },
    }),
    MetalView({
      shader: "source", get uniforms() { return new Float32Array([index() % 2, 2]); },
      onDrag: p => { messages.push(String(p.dx)); },
    }),
  ]);
  const [slider, page, metal] = app.tree.root.children;
  batch(() => { select(2); setTint(0x123456); });
  expect(app.commits[1]).toMatchObject({ commands: 2, properties: 5 });
  expect(slider.sent).toMatchObject({ min: 2, max: 3, value: 2.5 });
  setTint(undefined);
  expect(app.commits[2]).toMatchObject({ commands: 1, properties: 1, bytes: 15 });
  app.dispatch([event(page, "message", "hello"), event(metal, "dragStart", 0.5), event(metal, "drag", 0.75)]);
  expect(messages).toEqual(["hello", "0", "0.25"]);
  expect(app.tree.root.children[1]).toBe(page);
  expect(app.tree.root.children[2]).toBe(metal);
  expect(app.errors).toEqual([]);
  app.unmount();
});

test("a failed Solid replacement leaves the old root usable and disposes the failed owner", () => {
  const [count, add] = createSignal(0);
  const cleanups: string[] = [];
  const app = mount(() => {
    onCleanup(() => { cleanups.push("initial"); });
    return Button({ get label() { return String(count()); }, onPress: () => add(n => n + 1) });
  });
  const button = app.tree.root.children[0];
  app.render(() => {
    onCleanup(() => { cleanups.push("failed"); });
    throw Error("broken component");
  });
  expect(app.errors.map(String)).toEqual(["Error: broken component"]);
  expect(cleanups).toEqual(["failed"]);
  expect(app.commits).toHaveLength(1);
  app.dispatch([event(button, "press")]);
  expect(button.sent.label).toBe("1");
  app.render(() => Text({ children: "recovered" }));
  expect(cleanups).toEqual(["failed", "initial"]);
  expect(app.tree.root.children[0].sent.text).toBe("recovered");
  app.dispatch([event(button, "press")]);
  expect(count()).toBe(1);
  app.unmount();
  app.unmount();
  expect(app.tree.mounted.size).toBe(1);
});

test("Solid fragments flatten in order, update inline text and support conditional spreads", () => {
  const data = fixture.fragments();
  const app = mount(() => createComponent(data.App, {}));
  const [stack, spread] = app.tree.root.children;
  const [first, inline, last] = stack.children;
  data.setText("edited");
  expect(stack.children[1]).toBe(inline);
  expect(inline.sent.text).toBe("edited");
  data.setShow(true);
  expect(stack.children.map(n => n.sent.text)).toEqual(["first", "left", "right", "edited", "last"]);
  expect(stack.children[0]).toBe(first);
  expect(stack.children[4]).toBe(last);
  data.setShow(false);
  expect(stack.children.map(n => n.sent.text)).toEqual(["first", "edited", "last"]);
  data.setProps({ children: "spread", spacing: 9 });
  expect(spread.sent.spacing).toBe(9);
  expect(spread.children[0]?.sent.text).toBe("spread");
  data.setProps({});
  expect(spread.sent.spacing).toBeUndefined();
  expect(spread.children).toHaveLength(0);
  expect(app.errors).toEqual([]);
  app.unmount();
});

test("Solid List preserves its previous page through invalid keys or height", () => {
  const [data, set] = createSignal([1, 2]);
  const [height, resize] = createSignal(32);
  const app = mount(() => List({
    get data() { return data(); }, get rowHeight() { return height(); }, keyOf: n => n,
    children: n => Text({ get children() { return n(); } }),
  }));
  const list = app.tree.root.children[0];
  const second = list.children[1];
  set([2, 2, 2]);
  expect(app.errors.map(String)).toEqual(["Error: List keys must be unique"]);
  expect(list.sent.itemCount).toBe(2);
  expect(app.commits).toHaveLength(1);
  set([2, 3, 4]);
  expect(list.children[0]).toBe(second);
  resize(0);
  expect(String(app.errors[1])).toContain("rowHeight");
  expect(list.sent.rowHeight).toBe(32);
  resize(28);
  expect(list.sent.rowHeight).toBe(28);
  expect(app.commits).toHaveLength(3);
  app.unmount();
});

test("a nested Solid child edit retries a rejected initial native commit", () => {
  const [visible, show] = createSignal(false);
  let attempts = 0;
  const errors: unknown[] = [];
  const root = createRoot(() => {
    if (++attempts === 1) throw Error("rejected");
  }, error => errors.push(error));
  root.render(() => VStack({
    get children() { return visible() ? Text({ children: "visible" }) : null; },
  }));
  expect(root.tree.mounted.size).toBe(1);
  show(true);
  expect(attempts).toBe(2);
  expect(root.tree.mounted.size).toBe(3);
  expect(root.tree.root.children[0].children[0].sent.text).toBe("visible");
  expect(errors.map(String)).toEqual(["Error: rejected"]);
  root.unmount();
});

test("Solid rejects cross-root children and multiple parents without disturbing the original root", () => {
  let label!: ReturnType<typeof Text>;
  const app = mount(() => label = Text({ children: "Original" }));
  try {
    expect(() => mount(() => label)).toThrow("Expected a native Foreign Views component");
    expect(() => mount(() => {
      const shared = Text({ children: "Shared" });
      return [VStack({ children: shared }), VStack({ children: shared })];
    })).toThrow("two parents");
    expect(app.tree.root.children[0]).toBe(label);
    expect(app.labels()).toEqual(["Original"]);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Solid reports a throwing handler and keeps dispatching later actions", () => {
  const failure = Error("Could not save");
  const app = mount(() => {
    let attempts = 0;
    const [saved, set] = createSignal(false);
    return Button({
      get label() { return saved() ? "Saved" : "Save"; },
      onPress() { if (++attempts === 1) throw failure; set(true); },
    });
  });
  try {
    const button = app.control("Save");
    app.send(button, "press");
    expect(button.sent.label).toBe("Save");
    expect(app.errors).toEqual([failure]);
    app.send(button, "press");
    expect(button.sent.label).toBe("Saved");
    expect(app.errors).toHaveLength(1);
  } finally { app.unmount(); }
});
