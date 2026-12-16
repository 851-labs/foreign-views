import { expect, test } from "bun:test";
import { defineNativeView, EventID, HostTree, Instance } from "@foreign-views/core";
import { nativeComponent as reactComponent } from "@foreign-views/react";
import { nativeComponent as solidComponent } from "@foreign-views/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { createSignal } from "@foreign-views/solid/client";
import { changes } from "../src/inspect/changes";

const spec = defineNativeView({
  name: "tests.meter@1", props: { value: "number", unit: "string?" },
  events: { onChoose: "string", onReset: "void" }, binary: true,
});

test("versioned definitions reject ambiguous names, invalid options and unexpected events", () => {
  expect(() => defineNativeView({ ...spec, name: "tests.meter" })).toThrow("versioned");
  expect(() => defineNativeView({ ...spec, props: { onChoose: "boolean" } })).toThrow("property");
  const tree = new HostTree(() => {}, e => { throw e; });
  const props = { definition: spec, value: 2 };
  for (const bad of [{ value: NaN }, { value: "3" }, { unit: 3 }, { onPress() {} }, { onChoose: true },
    { data: [1] }, { layout: { nativeType: "another" } }]) {
    expect(() => new Instance(tree, "native", { ...props, ...bad })).toThrow();
  }
  const node = new Instance(tree, "native", props);
  expect(() => node.update({ ...props, definition: { ...spec, name: "other@1" } })).toThrow("Remount");
  expect(() => node.add(new Instance(tree, "text", {}))).toThrow("children");
});

test("React and Solid agree on module packets, retain the handle and route only live callbacks", () => {
  const Meter = reactComponent(spec), SolidMeter = solidComponent(spec);
  const data = new Uint8Array([0,255,5]);
  const [value, set] = createSignal(2);
  const received: string[] = [];
  const onChoose = (s: string) => { received.push(s); };
  const a = react(<Meter data={data} value={2} onChoose={onChoose} />);
  const b = solid(() => SolidMeter({ data, get value() { return value(); }, onChoose }));
  try {
    expect(a.packets).toEqual(b.packets);
    const id = a.nodes("native")[0].id;
    a.render(<Meter data={data} value={5} onChoose={onChoose} />);
    set(5);
    expect(a.packets).toEqual(b.packets);
    expect(changes(a.packets[1])).toEqual([{ id, op: "patch", keys: ["nativeConfig"] }]);
    a.render(<Meter data={data} value={5} onChoose={s => onChoose(s + "!")} />);
    expect(a.packets).toHaveLength(2);
    for (const host of [a,b]) {
      const node = host.nodes("native")[0];
      expect(node.id).toBe(id);
      host.send(node, "native", JSON.stringify({ name: "onChoose", value: "é" }));
      expect(() => node.dispatch({ id, event: EventID.native, text: '{"name":"constructor"}', number: 0 })).toThrow("Undeclared");
      expect(() => node.dispatch({ id, event: EventID.native, text: '{"name":"onChoose","value":1}', number: 0 })).toThrow("Invalid");
    }
    expect(received).toEqual(["é!", "é"]);
    const old = a.nodes("native")[0];
    a.render(null);
    a.send(old, "native", '{"name":"onChoose","value":"stale"}');
    expect(received).toHaveLength(2);
  } finally { a.unmount(); b.unmount(); }
});
