import { expect, spyOn, test } from "bun:test";
import { createViewRoot, View } from "../src/imperative";
import { request } from "../src/inspect/client";
import { bridgeStats, openRuntime } from "../src/runtime";
import { EventID } from "../src/schema";
import { defineNativeService, openServices } from "../src/services";
import type { Input } from "../src/tree";
import { settings, transport } from "./runtime-transport";

const window = { title: "Commands", width: 380, height: 340 };
const service = defineNativeService({
  name: "test.content@1", contract: "0".repeat(32),
  methods: { title: { input: "void", output: "string" } },
});
const nextFrame = () => new Promise<void>(resolve => setImmediate(resolve));

test("runtime accounts for actual packets and routes service replies outside renderer dispatch", async () => {
  using host = transport();
  using env = settings({ FOREIGN_VIEWS_INSPECT: "0", FOREIGN_VIEWS_TRACE: "1" });
  using trace = spyOn(console, "log").mockImplementation(() => {});
  using exit = spyOn(process, "exit").mockImplementation(() => { throw Error("exit requested"); });
  const initial = bridgeStats();
  const batches: Input[][] = [];
  const runtime = openRuntime<View>(window, (submit, report) => {
    const root = createViewRoot(submit, report);
    return { ...root, dispatch(events) { batches.push(events); root.dispatch(events); } };
  }, "test");
  const button = new View("button", { label: "Load", onPress() { button.set({ label: "Loaded" }); } });
  try {
    runtime.render(button);
    const stats = bridgeStats();
    expect(stats.nodes).toBe(1);
    expect(stats.commits - initial.commits).toBe(1);
    expect(stats.bytes - initial.bytes).toBe(host.packets[0].byteLength);
    expect(stats.commands - initial.commands).toBe(2);
    expect(stats.encodeMs).toBeGreaterThanOrEqual(initial.encodeMs);
    expect(stats.nativeMs).toBeGreaterThanOrEqual(initial.nativeMs);
    expect(trace.mock.calls[0][0]).toBe("commit");
    expect(JSON.parse(trace.mock.calls[0][1])).toMatchObject({ nodes: 1, bytes: host.packets[0].byteLength });

    const pending = service.title();
    expect(host.packets[1][8]).toBe(5);
    const reply = { id: 0, event: EventID.serviceReply, number: 1, second: 0, text: '"Ready"' };
    host.emit(reply);
    await nextFrame();
    expect(await pending).toBe("Ready");
    expect(batches).toBeEmpty();

    const press = { id: button.handle!, event: EventID.press, number: 0, second: 0, text: "" };
    host.emit(reply); // A late duplicate in a mixed batch must also be consumed.
    host.emit(press);
    await nextFrame();
    expect(batches).toEqual([[press]]);
    expect(button.props.label).toBe("Loaded");
    expect(host.packets[2][8]).toBe(2);
    expect(bridgeStats().commits - initial.commits).toBe(2);
  } finally {
    expect(runtime.close).toThrow("exit requested");
  }
  runtime.close();
  expect(host.closes).toBe(1);
  expect(exit.mock.calls).toEqual([[0]]);
  expect(button.handle).toBeUndefined();
  expect(bridgeStats().nodes).toBe(0);
  await expect(service.title()).rejects.toMatchObject({ code: "unavailable" });
});

test("an inspected runtime records input, frames and errors and releases its socket on shutdown", async () => {
  using host = transport();
  using env = settings({ NODE_ENV: "development", FOREIGN_VIEWS_INSPECT: "1", FOREIGN_VIEWS_TRACE: undefined });
  using errors = spyOn(console, "error").mockImplementation(() => {});
  using exit = spyOn(process, "exit").mockImplementation(() => { throw Error("exit requested"); });
  const runtime = openRuntime(window, createViewRoot, "sample");
  try {
    const button = new View("button", { label: "Save", onPress() { throw Error("save failed"); } });
    runtime.render(button);
    host.emit({ id: button.handle!, event: EventID.press, number: 0, text: "" });
    await nextFrame();
    expect(host.reports[0]).toContain("save failed");
    runtime.report("retry failed");
    runtime.report("");
    expect(errors).toHaveBeenCalledTimes(2);
    expect(host.reports.slice(1)).toEqual(["retry failed", ""]);
    expect(await request(process.pid, { cmd: "info" })).toMatchObject({ errors: 2, renderer: "sample", commits: 1 });
    expect(await request(process.pid, { cmd: "events" })).toMatchObject({ count: 1, recent: [{ event: "press" }] });
    expect((await request(process.pid, { cmd: "frames" })).pumps).toBeGreaterThan(0);
  } finally {
    expect(runtime.close).toThrow("exit requested");
  }
  await expect(request(process.pid, { cmd: "info" })).rejects.toThrow();
});

test("failed startup releases the native window without closing another host's services", () => {
  using host = transport();
  using errors = spyOn(console, "error").mockImplementation(() => {});
  expect(() => openRuntime(window, () => { throw Error("no renderer"); }, "test")).toThrow("no renderer");
  expect(host.closes).toBe(1);
  const existing = openServices(() => {});
  let unmounts = 0;
  try {
    for (const problem of [Error("cleanup failed"), Object.create(null)]) {
      expect(() => openRuntime(window, (submit, report) => ({
        ...createViewRoot(submit, report), unmount() { unmounts++; throw problem; },
      }), "test")).toThrow("already open");
    }
    expect(unmounts).toBe(2);
    expect(host.reports[0]).toContain("cleanup failed");
    expect(host.reports[1]).toBe("Unable to format the renderer error.");
    expect(errors).toHaveBeenCalledTimes(2);
    expect(host.closes).toBe(3);
    expect(() => openServices(() => {})).toThrow("already open");
  } finally { existing.close(); }
});

test("direct quit cancels pending work and reports cleanup failures without closing an active FFI callback", async () => {
  using host = transport();
  using env = settings({ FOREIGN_VIEWS_INSPECT: "0" });
  using errors = spyOn(console, "error").mockImplementation(() => {});
  const interrupts = process.listenerCount("SIGINT");
  const runtime = openRuntime(window, (submit, report) => ({
    ...createViewRoot(submit, report), unmount() { throw Error("release failed"); },
  }), "test");
  const pending = service.title();
  host.terminate();
  runtime.close();
  await expect(pending).rejects.toMatchObject({ code: "closed" });
  expect(process.listenerCount("SIGINT")).toBe(interrupts);
  expect(host.closes).toBe(0);
  expect(host.reports[0]).toContain("release failed");
  expect(errors).toHaveBeenCalledTimes(1);
});
