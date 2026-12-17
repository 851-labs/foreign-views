import { expect, spyOn, test } from "bun:test";
import * as core from "@foreign-views/core";
import { createRoot, nativeComponent, runApp } from "@foreign-views/solid";
import { Button, Text } from "@foreign-views/swiftui/solid";
import { createSignal, onCleanup } from "@foreign-views/solid/client";
import { embed } from "@foreign-views/solid/embedded";
import { openRuntime as openScriptWindow } from "../../core/src/embedded/window";
import { changes } from "../../core/src/inspect/changes";
import { withPanelHost } from "../../core/tests/script-host";

test("Solid runApp mounts a reactive factory and replaces its owner on render", () => withPanelHost(host => {
  const options = { title: "Inspector", width: 360, height: 220 };
  const windows: unknown[] = [];
  host.native.open = json => { windows.push(JSON.parse(json)); return ""; };
  host.native.close = () => host.dispose();
  const open = spyOn(core, "openRuntime").mockImplementation(openScriptWindow);
  const [name, setName] = createSignal("First");
  let cleanups = 0;
  try {
    const app = runApp(options, () => {
      onCleanup(() => { cleanups++; });
      return Text({ get children() { return name(); } });
    });
    expect(open).toHaveBeenCalledWith(options, createRoot, "solid");
    expect(windows).toEqual([options]);
    const label = changes(host.packets[0]).find(row => row.keys.includes("text"))!;
    setName("Second");
    expect(changes(host.packets[1])).toEqual([{ id: label.id, op: "patch", keys: ["text"] }]);
    app.render(() => Text({ children: "Replacement" }));
    expect(cleanups).toBe(1);
    const count = host.packets.length;
    setName("Stale");
    expect(host.packets).toHaveLength(count);
    app.close();
    expect(host.errors).toEqual([]);
  } finally { open.mockRestore(); }
}));

test("embedded Solid tracks input in named slots without replacing the owner or event target", () => withPanelHost(host => {
  const spec = core.defineNativeView({
    name: "test.solidPanel@1", props: {}, events: {}, children: true, slots: ["title", "actions"],
  });
  const Panel = nativeComponent(spec);
  host.capabilities.push({ name: spec.name, kind: "appkit", children: true });
  let mounts = 0, cleanups = 0;
  embed<{ title: string; id: number }, number>(props => {
    mounts++;
    onCleanup(() => { cleanups++; });
    const button = Button({ label: "Select", onPress: () => props.send(props.input.id) });
    return Panel({ slots: { actions: button, title: Text({ get children() { return props.input.title; } }) } });
  }, { requires: [spec] });
  expect(mounts).toBe(0);
  host.update({ title: "First", id: 1 });
  const rows = changes(host.packets[0]);
  const title = rows.find(row => row.keys.includes("text"))!;
  const button = rows.find(row => row.keys.includes("label"))!;
  host.event(button.id, core.EventID.press);
  host.update({ title: "Second", id: 2 });
  expect(changes(host.packets[1])).toEqual([{ id: title.id, op: "patch", keys: ["text"] }]);
  host.event(button.id, core.EventID.press);
  expect(host.messages).toEqual([1, 2]);
  expect(mounts).toBe(1);
  expect(cleanups).toBe(0);
  host.dispose();
  expect(cleanups).toBe(1);
  expect(host.errors).toEqual([]);
}));
