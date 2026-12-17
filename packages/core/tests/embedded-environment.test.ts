import { expect, test } from "bun:test";
import { createViewRoot } from "@foreign-views/core";
import { registerPanel } from "@foreign-views/core/embedded";
import { Text } from "@foreign-views/swiftui";
import { installEnvironment, scope } from "../src/embedded/environment";
import { withPanelHost } from "./script-host";

test("a Swift script receives local encoding, time, UUIDs and logging without changing Bun", async () => {
  const original = [TextEncoder, performance, crypto, console, setTimeout, AbortController];
  await withPanelHost(({ context, logs, native }) => {
    expect(new context.TextEncoder().encode("π 🐳")).toEqual(new TextEncoder().encode("π 🐳"));
    expect(context.performance.now()).toBe(native.now());
    expect(context.crypto!.randomUUID()).toBe(native.uuid!());
    context.console.log("page", 3, true);
    context.console.warn("offline");
    expect(logs).toEqual(["page 3 true", "offline"]);
    expect([TextEncoder, performance, crypto, console, setTimeout, AbortController]).toEqual(original);
    const minimal = installEnvironment({ __foreignHost: { ...native, uuid: undefined } })!;
    expect(minimal.crypto).toBeUndefined();
    expect(() => installEnvironment({ __foreignHost: { ...native, protocol: 99, now: () => -1 } }))
      .toThrow("Incompatible Foreign Views script host");
    expect(scope).toBe(minimal);
    expect(minimal.performance.now()).toBe(native.now());
  });
  expect([TextEncoder, performance, crypto, console, setTimeout, AbortController]).toEqual(original);
});

test("timers clamp delays, forward arguments and honor cancellation and host limits", () => withPanelHost(host => {
  registerPanel(createViewRoot, () => ({ update() {} }));
  const env = host.context;
  const seen: unknown[] = [];
  const timeout = env.setTimeout((...args) => seen.push(args), -1, "ready", 7);
  const repeat = env.setInterval(() => seen.push("tick"), Infinity);
  const immediate = env.setImmediate(value => seen.push(value), "now");
  const cancelled = env.setImmediate(() => seen.push("cancelled"));
  expect(host.timers.get(timeout)).toEqual({ delay: 0, repeats: false });
  expect(host.timers.get(repeat)).toEqual({ delay: 2_147_483_647, repeats: true });
  expect(host.timers.get(immediate)).toEqual({ delay: 0, repeats: false });
  env.clearImmediate(cancelled);
  for (const id of [cancelled, immediate, timeout, timeout, repeat, repeat]) host.fire(id);
  env.clearInterval(repeat);
  env.clearTimeout(timeout);
  host.fire(repeat);
  expect(seen).toEqual(["now", ["ready", 7], "tick", "tick"]);
  expect(host.timers.size).toBe(0);
  expect(() => env.setTimeout(null as never)).toThrow("callback");
  host.native.timer = () => false;
  expect(() => env.setTimeout(() => seen.push("refused"))).toThrow("Cannot schedule");
}));

test("driver teardown failure still unmounts its tree and releases all Swift timers", () => withPanelHost(host => {
  const value = new Text(0);
  let ticks = 0;
  registerPanel(createViewRoot, (_, send, render) => {
    render(value);
    return { update() {}, dispose() { send("late"); throw Error("cleanup failed"); } };
  });
  host.update(null);
  const id = host.context.setInterval(() => { ticks++; }, 10);
  host.context.setTimeout(() => { ticks++; });
  expect(host.timers.size).toBe(2);
  expect(value.handle).toBeDefined();
  expect(() => host.dispose()).toThrow("cleanup failed");
  expect(value.handle).toBeUndefined();
  expect(host.timers.size).toBe(0);
  host.fire(id);
  expect(ticks).toBe(0);
  expect(host.messages).toHaveLength(0);
}));

test("microtask failures reach Swift with bounded diagnostics", () => withPanelHost(async host => {
  const events: number[] = [];
  const error = new Error("mistake");
  error.stack = undefined;
  host.context.queueMicrotask(() => { events.push(1); throw error; });
  host.context.queueMicrotask(() => { events.push(2); throw "a".repeat(5000); });
  expect(events).toEqual([]);
  await Promise.resolve();
  expect(events).toEqual([1, 2]);
  await Promise.resolve();
  expect(host.errors).toEqual(["mistake\n", "a".repeat(4096)]);
}));

test("cancellation preserves the first reason and delivers one abort to each active listener", () => withPanelHost(host => {
  const controller = new host.context.AbortController();
  const { signal } = controller;
  const listeners: string[] = [];
  const removed = () => listeners.push("removed");
  signal.throwIfAborted();
  signal.addEventListener("abort", removed);
  signal.removeEventListener("abort", removed);
  signal.addEventListener("change", () => listeners.push("unrelated"));
  signal.addEventListener("abort", event => {
    expect(event).toMatchObject({ type: "abort", target: signal });
    listeners.push("listener");
  });
  signal.onabort = () => listeners.push("onabort");
  const reason = new Error("new search");
  controller.abort(reason);
  signal.addEventListener("abort", () => listeners.push("late"));
  controller.abort(new Error("duplicate"));
  expect(listeners).toEqual(["onabort", "listener"]);
  expect(signal.aborted).toBeTrue();
  expect(signal.reason).toBe(reason);
  expect(() => signal.throwIfAborted()).toThrow(reason);
  const fallback = new host.context.AbortController();
  fallback.abort();
  expect(fallback.signal.reason).toMatchObject({ name: "AbortError" });
}));
