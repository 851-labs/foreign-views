import { expect, spyOn, test } from "bun:test";
import { dlopen } from "bun:ffi";
import { closeSync, fstatSync, writeSync } from "node:fs";
import { systemClock } from "../src/clock";
import { launch } from "../src/runtime";
import { runHost, startScheduler } from "../src/scheduler";
import { transport } from "./runtime-transport";

test("system clock cancellation works before delivery and inside a repeating callback", async () => {
  const start = systemClock.now;
  const ticks: number[] = [];
  const done = Promise.withResolvers<void>();
  let cancelled = false;
  const cancel = systemClock.after(1, () => { cancelled = true; });
  cancel();
  const stop = systemClock.every(2, () => {
    ticks.push(systemClock.now);
    if (ticks.length === 2) { stop(); done.resolve(); }
  });
  try {
    await done.promise;
    await new Promise<void>(resolve => systemClock.after(6, resolve));
    expect(ticks).toHaveLength(2);
    expect(ticks[0]).toBeGreaterThan(start);
    expect(ticks[1]).toBeGreaterThan(ticks[0]);
    expect(cancelled).toBe(false);
  } finally { stop(); }
});

test("only the renderer entry runs the application's main function", () => {
  const result = Promise.resolve("loaded");
  expect(runHost(false, () => { throw Error("worker loaded the launcher"); }, () => result)).toBe(result);
});

test("launcher forwards arguments and bounds the wait for a blocked renderer on quit", async () => {
  using host = transport();
  using exit = spyOn(process, "exit").mockReturnValue(undefined as never);
  using errors = spyOn(console, "error").mockImplementation(() => {});
  // Keep worker and process termination local to this test. Never emit a
  // signal on the process, which may also host other applications' tests.
  let worker!: Renderer;
  class Renderer extends EventTarget {
    onerror?: (event: ErrorEvent) => void;
    constructor(readonly entry: string, readonly options: WorkerOptions) { super(); worker = this; }
  }
  const Worker = globalThis.Worker;
  const prior = process.listeners("SIGTERM");
  host.running = false;
  try {
    globalThis.Worker = Renderer as unknown as typeof Worker;
    launch(() => { throw Error("unexpected main-thread renderer"); });
  } finally { globalThis.Worker = Worker; }
  const quit = process.listeners("SIGTERM").find(listener => !prior.includes(listener))!;
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(host.waits).toEqual([500]);
    expect(worker.entry).toBe(Bun.main);
    expect(worker.options).toEqual({ name: "Foreign Views", argv: process.argv.slice(2) });
    worker.dispatchEvent(new CloseEvent("close", { code: 4 }));
    worker.onerror!(new ErrorEvent("error", { message: "bad entry" }));
    expect(errors).toHaveBeenCalledWith("bad entry");
    expect(exit.mock.calls).toEqual([[4], [1]]);
    using deadline = spyOn(globalThis, "setTimeout").mockReturnValue({ unref() {} } as NodeJS.Timeout);
    host.running = true;
    quit("SIGTERM");
    expect(host.requests).toBe(1);
    expect(exit).toHaveBeenCalledTimes(2);
    const [expire, delay] = deadline.mock.calls[0];
    expect(delay).toBe(2000);
    expire();
    expect(exit).toHaveBeenLastCalledWith(0);
    // A host that has no window yet exits immediately.
    host.running = false;
    exit.mockImplementation(() => { throw Error("exit now"); });
    expect(() => quit("SIGTERM")).toThrow("exit now");
    expect(exit).toHaveBeenLastCalledWith(0);
    expect(deadline).toHaveBeenCalledTimes(1);
  } finally {
    process.off("SIGINT", quit);
    process.off("SIGTERM", quit);
  }
});

test("the worker rejects a missing wake descriptor before starting a read", () => {
  expect(() => startScheduler(false, { wait: () => true, wakeFD: () => -1, step: () => true },
    () => {}, () => {}, () => {})).toThrow("connect");
});

test("a broken worker step reports the fault and closes its read descriptor before shutdown", async () => {
  const lib = dlopen(process.platform === "darwin" ? "/usr/lib/libSystem.B.dylib" : "libc.so.6", {
    socketpair: { args: ["i32", "i32", "i32", "ptr"], returns: "i32" },
  });
  const pair = new Int32Array(2);
  try { expect(lib.symbols.socketpair(1, 1, 0, pair)).toBe(0); }
  finally { lib.close(); }
  const [read, write] = pair;
  const finished = Promise.withResolvers<void>();
  const events: string[] = [];
  let steps = 0;
  const stop = startScheduler(false, {
    wait() { throw Error("worker must not block"); },
    wakeFD() { return read; },
    step() {
      if (++steps === 2) throw Error("step failed");
      return true;
    },
  }, () => {
    events.push("dispatch");
    writeSync(write, Buffer.of(1));
    throw Error("handler failed");
  }, () => { events.push("close"); finished.resolve(); },
  error => events.push((error as Error).message));
  try {
    writeSync(write, Buffer.of(1));
    await finished.promise;
    expect(events).toEqual(["dispatch", "handler failed", "step failed", "close"]);
    expect(() => fstatSync(read)).toThrow("EBADF");
  } finally { stop(); closeSync(write); }
});
