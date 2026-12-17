import { expect, spyOn, test } from "bun:test";
import { useEffect, useState } from "react";
import * as core from "@foreign-views/core";
import { createRoot, nativeComponent, runApp } from "@foreign-views/react";
import { Button, Text } from "@foreign-views/swiftui/react";
import { embed } from "@foreign-views/react/embedded";
import { openRuntime as openScriptWindow } from "../../core/src/embedded/window";
import { changes } from "../../core/src/inspect/changes";
import { withPanelHost } from "../../core/tests/script-host";

test("React runApp opens the requested window and returns its live render and close handles", () => withPanelHost(host => {
  const options = { title: "Counter", width: 320, height: 240 };
  const windows: unknown[] = [];
  let closed = false;
  host.native.open = json => { windows.push(JSON.parse(json)); return ""; };
  host.native.close = () => { closed = true; };
  const open = spyOn(core, "openRuntime").mockImplementation(openScriptWindow);
  try {
    const app = runApp(options, <Text>First</Text>);
    expect(open).toHaveBeenCalledWith(options, createRoot, "react");
    expect(windows).toEqual([options]);
    const label = changes(host.packets[0]).find(row => row.keys.includes("text"))!;
    app.render(<Text>Second</Text>);
    expect(changes(host.packets[1])).toEqual([{ id: label.id, op: "patch", keys: ["text"] }]);
    app.close();
    expect(closed).toBeTrue();
    expect(host.errors).toEqual([]);
  } finally { open.mockRestore(); }
}));

test("embedded React updates the input of a stateful component inside named slots", () => withPanelHost(host => {
  const spec = core.defineNativeView({
    name: "test.reactPanel@1", props: {}, events: {}, children: true, slots: ["title", "actions"],
  });
  const Panel = nativeComponent(spec);
  host.capabilities.push({ name: spec.name, kind: "appkit", children: true });
  let cleanups = 0;
  embed<string, { name: string; count: number }>(function Picker({ input, send }) {
    const [count, setCount] = useState(0);
    useEffect(() => () => { cleanups++; }, []);
    function select() {
      setCount(count + 1);
      send({ name: input, count: count + 1 });
    }
    return <Panel slots={{
      actions: <Button label={input} onPress={select} />,
      title: <Text>{count}</Text>,
    }} />;
  }, { requires: [spec] });
  expect(host.packets).toHaveLength(0);
  host.update("First");
  const button = changes(host.packets[0]).find(row => row.keys.includes("label"))!;
  host.event(button.id, core.EventID.press);
  host.update("Second");
  expect(changes(host.packets.at(-1)!)).toEqual([{ id: button.id, op: "patch", keys: ["label"] }]);
  host.event(button.id, core.EventID.press);
  expect(host.messages).toEqual([{ name: "First", count: 1 }, { name: "Second", count: 2 }]);
  expect(cleanups).toBe(0);
  host.dispose();
  expect(cleanups).toBe(1);
  expect(host.errors).toEqual([]);
}));
