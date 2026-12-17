import { expect, test } from "bun:test";
import { batchBindings as batch, binding, HostTree, Instance, signal, type BoundText } from "@foreign-views/core";
import { Action, Button, Text, VStack } from "@foreign-views/swiftui/react";
import { mount as react } from "@foreign-views/react/testing";
import { Action as SolidAction, Button as SolidButton, Text as SolidText, VStack as SolidStack } from "@foreign-views/swiftui/solid";
import { createSignal } from "@foreign-views/solid/client";
import { mount as solid } from "@foreign-views/solid/testing";
import { changes } from "../src/inspect/changes";

function store<T>(value: T) {
  const callbacks = new Set<() => void>();
  const source = binding(() => value, notify => {
    callbacks.add(notify);
    return () => { callbacks.delete(notify); };
  });
  return { callbacks, source, set(next: T) { value = next; callbacks.forEach(notify => notify()); } };
}

for (const mode of ["React", "Solid"]) {
  test(mode + " patches only the bound property and unsubscribes without rerendering", () => {
    const selected = store(false), disabled = store(false), opacity = store(0.4);
    const sources = [selected, disabled, opacity];
    const bindProps = { selected: selected.source, disabled: disabled.source, opacity: opacity.source };
    let renders = 0;
    const props = { label: "Track", bindProps, onPress() {} };
    function Row() {
      renders++;
      return <VStack><Text>Static</Text><Action {...props}/></VStack>;
    }
    const app = mode === "React" ? react(<Row/>) : solid(() => {
      renders++;
      return SolidStack({ children: [SolidText({ children: "Static" }), SolidAction(props)] });
    });
    const node = app.control("Track");
    const changed = (key: string, value: number | boolean) => {
      expect(node.sent[key]).toBe(value);
      expect(changes(app.packets.at(-1)!)).toEqual([{ id: node.id, op: "patch", keys: [key] }]);
      expect(app.packets.at(-1)!.length).toBe(key === "opacity" ? 23 : 16);
    };
    try {
      expect(sources.map(s => s.callbacks.size)).toEqual([1,1,1]);
      batch(() => selected.set(true));
      changed("selected", true);
      batch(() => disabled.set(true));
      changed("disabled", true);
      batch(() => opacity.set(1));
      changed("opacity", 1);
      batch(() => { selected.set(true); disabled.set(true); opacity.set(1); });
      expect(app.packets).toHaveLength(4);
      batch(() => { selected.set(false); disabled.set(false); opacity.set(0.5); });
      expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 3 });
      expect(app.tree.mounted.get(node.id)).toBe(node);
      expect(renders).toBe(1);
      expect(app.errors).toEqual([]);
    } finally { app.unmount(); }
    expect(sources.map(s => s.callbacks.size)).toEqual([0,0,0]);
  });

  test(mode + " releases obsolete sources, reuses stable readers and rejects competing writers", () => {
    const a = store(false), b = store(false), opacity = store(0.25);
    const base = { label: "Track", onPress() {} };
    const props = (toggle: typeof a) => ({ disabled: toggle.source, selected: toggle.source, opacity: opacity.source });
    const [active, set] = createSignal(props(a));
    const reactApp = mode === "React" ? react(<Button {...base} bindProps={props(a)}/>) : undefined;
    const app = reactApp ?? solid(() => SolidButton({ ...base, get bindProps() { return active(); } }));
    try {
      const old = [...a.callbacks][0], stable = [...opacity.callbacks][0];
      expect(a.callbacks.size).toBe(1);
      if (reactApp) reactApp.render(<Button {...base} bindProps={props(b)}/>);
      else set(props(b));
      expect(a.callbacks.size).toBe(0);
      expect(b.callbacks.size).toBe(1);
      expect([...opacity.callbacks][0]).toBe(stable);
      batch(old);
      expect(app.packets).toHaveLength(1);
      batch(() => b.set(true));
      expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 2 });
      const conflict = { ...base, disabled: false, bindProps: { disabled: a.source } };
      expect(() => mode === "React" ? react(<Button {...conflict}/>) : solid(() => SolidButton(conflict)))
        .toThrow("Two writers");
      expect(a.callbacks.size).toBe(0);
    } finally { app.unmount(); }
    expect(b.callbacks.size + opacity.callbacks.size).toBe(0);
  });
}

test("Text combines a bound label and opacity, recovers from failed output and clears removed sources", () => {
  const value = signal<BoundText>("A"), opacity = signal(0.5);
  const app = react(<Text bind={value} bindProps={{ opacity }} />);
  const label = app.nodes("text")[0];
  try {
    batch(() => opacity.set(-1));
    batch(() => opacity.set(Number.NaN));
    batch(() => { opacity.set(0.8); value.set({ text: "B", opacity: 1 }); });
    expect(app.packets).toHaveLength(1);
    expect(label.sent).toMatchObject({ text: "A", opacity: 0.5 });
    expect(app.errors.map(String)).toHaveLength(3);
    expect(String(app.errors.at(-1))).toContain("Two writers for Text.opacity");
    batch(() => value.set("B"));
    expect(label.sent).toMatchObject({ text: "B", opacity: 0.8 });
    app.render(<Text bind={value} />);
    expect(label.sent).toEqual({ text: "B" });
    batch(() => opacity.set(0.9));
    expect(app.packets).toHaveLength(3);
  } finally { app.unmount(); }
});

test("invalid binding names and snapshots do not leak to the wire", () => {
  const reports: unknown[] = [];
  const tree = new HostTree(() => { throw Error("unexpected submit"); }, e => reports.push(e));
  const selected = signal(false);
  expect(() => new Instance(tree, "text", { bindProps: { selected } })).toThrow("Unsupported binding");
  expect(() => new Instance(tree, "action", { bindProps: { title: selected } })).toThrow("Unsupported binding");
  expect(() => new Instance(tree, "button", { bindProps: { opacity: true } })).toThrow("Expected a binding");
  tree.root.add(new Instance(tree, "button", { bindProps: { disabled: signal("bad") } }));
  tree.flush();
  expect(reports.map(String)).toEqual(["RangeError: Invalid bound button.disabled"]);
  expect(tree.mounted.size).toBe(1);
});
