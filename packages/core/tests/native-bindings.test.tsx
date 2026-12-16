import { expect, test } from "bun:test";
import { defineNativeView, ModuleView, type NativeEdit, type NativeProps } from "@foreign-views/core";
import { mount } from "@foreign-views/appkit/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";

const spec = defineNativeView({
  name: "test.mixer@1", props: { title: "string", active: "boolean", level: "number" },
  events: { onLevel: "number", onActive: "boolean", onDone: "void" },
  bindings: { level: "onLevel", active: "onActive" },
});

test("each field acknowledges accepted and rejected edits across the three adapters", () => {
  const Mixer = reactView(spec), SignalMixer = solidView(spec);
  const levels: NativeEdit[] = [], toggles: NativeEdit[] = [];
  let completions = 0;
  const props: NativeProps<typeof spec> = {
    level: 3, active: false, title: "Gain",
    onLevel(value, edit) { expect(typeof value).toBe("number"); levels.push(edit); },
    onActive(value, edit) { expect(value).toBe(true); toggles.push(edit); },
    onDone() { completions++; },
  };
  const hosts = [mount(new ModuleView(spec, props)), react(<Mixer {...props}/>), solid(() => SignalMixer(props))];
  try {
    for (const host of hosts) {
      const node = host.nodes("native")[0];
      const change = (name: string, value: number | boolean, n: number) =>
        host.send(node, "native", JSON.stringify({ name, value }), n);
      change("onLevel", 5, 1);
      change("onActive", true, 1);
      change("onLevel", 8, 3);
      change("onLevel", 4, 2);
      change("onLevel", 5, 3);
      change("onLevel", 5, 0);
      host.send(node, "native", '{"name":"onDone"}');
      expect(host.errors).toEqual([]);
      expect(host.packets).toHaveLength(4);
      expect(JSON.parse(node.sent.nativeConfig as string)).toEqual({
        level: 3, active: false, title: "Gain", editSequences: { level: 3, active: 1 },
      });
    }
    expect(hosts[0].packets).toEqual(hosts[1].packets);
    expect(hosts[1].packets).toEqual(hosts[2].packets);
    expect(completions).toBe(3);
    expect(levels.map(e => e.isCurrent())).toEqual([false,true,false,true,false,true]);
    expect(toggles.map(e => e.isCurrent())).toEqual([true,true,true]);
  } finally { for (const host of hosts) host.unmount(); }
  expect([...levels,...toggles].every(e => !e.isCurrent())).toBe(true);
});

test("an invalid payload cannot consume the revision of the next valid edit", () => {
  const seen: number[] = [];
  const view = new ModuleView(spec, {
    level: 0, active: true, title: "Volume", onLevel(value, edit) {
      seen.push(edit.revision);
      view.set({ level: Math.min(1, value) });
    },
  });
  const app = mount(view);
  try {
    const node = app.nodes("native")[0];
    expect(() => app.send(node, "native", '{"name":"onLevel","value":false}', 1)).toThrow();
    app.send(node, "native", '{"name":"onLevel","value":3}', 1);
    expect(seen).toEqual([1]);
    expect(JSON.parse(node.sent.nativeConfig as string)).toMatchObject({level: 1, editSequences: { level: 1 }});
    expect(app.packets).toHaveLength(2);
  } finally { app.unmount(); }
});
