import { expect, test } from "bun:test";
import {
  batch, createViewRoot, defineNativeService, EventID, type CommitStats, type View,
} from "@foreign-views/core";
import { registerPanel } from "@foreign-views/core/embedded";
import { Button, Text } from "@foreign-views/swiftui";
import { button } from "@foreign-views/appkit";
import * as panel from "../src/embedded/runtime";
import * as standalone from "../src/embedded/window";
import { changes } from "../src/inspect/changes";
import { withPanelHost } from "./script-host";

const options = { title: "Library", width: 400, height: 240 };
const open = () => standalone.openRuntime(options, createViewRoot, "typescript");
const embed = () => registerPanel(createViewRoot, () => ({ update() {} }));

test("a script requires its matching host, schema and compiled controls before starting", async () => {
  expect(embed).toThrow("ForeignView in Swift");
  expect(open).toThrow("standalone window");
  await withPanelHost(host => {
    expect(open).toThrow("standalone window");
    expect(panel.launch).toThrow("Swift owns the window");
    expect(panel.openRuntime).toThrow("Swift owns the window");
    host.native.schema++;
    expect(embed).toThrow("schema mismatch");
    host.native.schema--;
    expect(() => registerPanel(createViewRoot, () => ({ update() {} }), { requires: [button] }))
      .toThrow(button.name);
    expect(host.context.__foreignPanel).toBeUndefined();
    embed();
    expect(embed).toThrow("only one root");
  });
  expect(embed).toThrow("ForeignView in Swift");
});

test("panel updates preserve the control and events stop at disposal", () => withPanelHost(host => {
  let view!: InstanceType<typeof Button>, reply!: (value: unknown) => void;
  let starts = 0, disposals = 0;
  registerPanel<string, unknown, View>(createViewRoot, (label, send, render) => {
    starts++;
    reply = send;
    view = new Button({ label, onPress() { send({ chosen: view.props.label }); } });
    render(view);
    return {
      update(title) { batch(() => view.set({ label: title })); },
      dispose() { disposals++; send("late"); },
    };
  });
  expect(host.packets).toHaveLength(0);
  host.update("Ocean 🐋");
  const id = view.handle!;
  host.event(id, EventID.press);
  host.update("Lagoon");
  host.event(id, EventID.press);
  expect(starts).toBe(1);
  expect(view.handle).toBe(id);
  expect(changes(host.packets[1])).toEqual([{ op: "patch", id, keys: ["label"] }]);
  expect(() => reply({ nested: [NaN] })).toThrow("finite number");
  expect(() => reply(undefined)).toThrow("JSON message");
  host.dispose();
  host.update("Stale");
  host.event(id, EventID.press);
  host.dispose();
  expect(disposals).toBe(1);
  expect(view.handle).toBeUndefined();
  expect(view.props.label).toBe("Lagoon");
  expect(host.messages).toEqual([{ chosen: "Ocean 🐋" }, { chosen: "Lagoon" }]);
  // Swift already removed this panel. No unmount transaction crosses the bridge.
  expect(host.packets).toHaveLength(2);
  expect(host.errors).toEqual([]);
}));

test("a standalone window strips requirements, traces accepted commits and forwards close", () => withPanelHost(host => {
  const opened: unknown[] = [], traces: CommitStats[] = [];
  let closed = 0;
  host.native.open = json => { opened.push(JSON.parse(json)); return ""; };
  host.native.close = () => { closed++; };
  host.native.trace = json => traces.push(JSON.parse(json));
  host.capabilities.push({ name: button.name, kind: "appkit", children: false });
  expect(embed).toThrow("ForeignView in Swift");
  expect(standalone.nativeCapabilities()).toEqual(host.capabilities);
  const initial = standalone.bridgeStats();
  const label = new Text("Indexing");
  const app = standalone.openRuntime({ ...options, requires: [button] }, createViewRoot, "typescript");
  expect(opened).toEqual([options]);
  expect(standalone.launch(() => { app.render(label); return label.handle; })).toBe(label.handle!);
  const submit = host.native.submit;
  host.native.submit = () => "Host refused update";
  batch(() => label.setText("Retry"));
  expect(host.errors[0]).toStartWith("Host refused update\n");
  expect(traces).toHaveLength(1);
  host.native.submit = submit;
  batch(() => label.setText("Ready"));
  expect(traces.map(row => row.nodes)).toEqual([1, 1]);
  expect(traces.map(row => row.bytes)).toEqual(host.packets.map(packet => packet.length));
  const snapshot = standalone.bridgeStats();
  for (const key of ["bytes", "commands", "encodeMs", "nativeMs"] as const) {
    expect(snapshot[key]).toBeCloseTo(initial[key] + traces[0][key] + traces[1][key], 5);
  }
  expect(snapshot.commits - initial.commits).toBe(2);
  app.close();
  expect(closed).toBe(1);
  host.dispose();
  expect(traces.at(-1)?.nodes).toBe(0);
  expect(standalone.bridgeStats().nodes).toBe(0);
  expect(snapshot.nodes).toBe(1);
}));

test("a declined window open reports the Swift reason", () => withPanelHost(host => {
  host.native.open = () => "Display unavailable";
  host.native.close = () => {};
  expect(open).toThrow("Display unavailable");
  expect(host.packets).toHaveLength(0);
}));

test("service replies bypass the renderer and panel teardown closes outstanding calls", () => withPanelHost(async host => {
  const catalog = defineNativeService({
    name: "library.index@1", contract: "f".repeat(32),
    methods: { count: { input: "void", output: "integer" } },
  });
  host.capabilities.push({ name: catalog.name, kind: "service", children: false, contract: catalog.contract });
  const forwarded: number[] = [];
  registerPanel(submit => {
    const root = createViewRoot(submit);
    return { ...root, dispatch(events) { forwarded.push(...events.map(e => e.event)); } };
  }, () => ({ update() {} }), { requires: [catalog] });
  const pending = catalog.count();
  const packet = new DataView(host.packets[0].buffer);
  expect(packet.getUint8(8)).toBe(5);
  host.event(0, EventID.serviceReply, packet.getUint32(9, true), 0, "28");
  expect(await pending).toBe(28);
  host.event(2, EventID.press);
  expect(forwarded).toEqual([EventID.press]);
  const closing = catalog.count();
  host.dispose();
  await expect(closing).rejects.toMatchObject({ code: "closed" });
}));
