import { expect, test } from "bun:test";
import { defineNativeView, dispatchModule, encodeModule, EventID, HostTree, Instance, ModuleView, View } from "@foreign-views/core";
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
  expect(() => defineNativeView({ ...spec, contract: "bad" })).toThrow("Invalid native component declaration");
  expect(() => defineNativeView({ ...spec, textInput: true })).toThrow("require a string onChange");
  expect(() => defineNativeView({ ...spec, textInput: true, props: { revision: "integer" }, events: { onChange: "string" } }))
    .toThrow("manage their own revision");
  // @ts-expect-error A decoded declaration must use a command map.
  expect(() => defineNativeView({ ...spec, commands: ["reset"] })).toThrow("Invalid native commands");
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

test("a leaf module refuses children without taking ownership of the proposed child", () => {
  const meter = new ModuleView(spec, { value: 1 });
  const label = new View("text", { children: "dB" });
  expect(() => meter.setChildren([label])).toThrow("tests.meter@1 cannot have children");
  expect(meter.children).toHaveLength(0);
  expect(new View("vstack", {}, [meter, label]).children[1]).toBe(label);
});

test("config and event limits count the encoded UTF-8 bytes, including JSON framing", () => {
  const values: number[] = [];
  const props = { definition: spec, value: 2, onChoose: (s: string) => values.push(s.length) };
  // Each é uses one JS code unit but two bytes on the wire.
  const large = "é".repeat(2 * 1024 * 1024);
  const event = (value: string) => JSON.stringify({ name: "onChoose", value });
  const fits = large.slice(0, -32);
  expect(encodeModule({ ...props, unit: fits }).nativeType).toBe(spec.name);
  dispatchModule(props, event(fits));
  expect(() => encodeModule({ ...props, unit: large })).toThrow("Native configuration exceeds 4 MiB");
  expect(() => dispatchModule(props, event(large))).toThrow("Native event exceeds 4 MiB");
  expect(values).toEqual([fits.length]);
});

test("a module event targeting a built-in control cannot invoke its press handler", () => {
  const tree = new HostTree(() => {}, error => { throw error; });
  let presses = 0;
  const button = new Instance(tree, "button", { label: "Save", onPress: () => { presses++; } });
  tree.installRoot(button);
  const input = { id: button.id, number: 0, text: '{"name":"onPress"}' };
  button.dispatch({ ...input, event: EventID.native });
  expect(presses).toBe(0);
  button.dispatch({ ...input, event: EventID.press });
  expect(presses).toBe(1);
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
