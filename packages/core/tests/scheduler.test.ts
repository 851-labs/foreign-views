import { dlopen } from "bun:ffi";
import { closeSync, writeSync } from "node:fs";
import { startScheduler } from "../src/scheduler";

// Exercise the real Bun worker, stream and socket without opening an NSWindow.
if (Bun.isMainThread) {
  const { expect, test } = await import("bun:test");

  test.skipIf(process.platform !== "darwin")("idle worker wakes on input and recovers after a handler throws", async () => {
    const worker = new Worker(import.meta.path);
    const log: string[] = [];
    try {
      const code = await new Promise<number>((resolve, reject) => {
        worker.onmessage = event => log.push(event.data);
        worker.onerror = event => reject(Error(event.message));
        worker.addEventListener("close", event => resolve(event.code));
      });
      expect(code).toBe(0);
      expect(log).toEqual(["timer", "step", "dispatch", "handler error", "step", "dispatch", "step", "close"]);
    } finally {
      worker.terminate();
    }
  });

  test("main-thread fallback bounds its wait and cancels after close", async () => {
    const log: string[] = [];
    const done = Promise.withResolvers<void>();
    const stop = startScheduler(Bun.isMainThread, {
      wait(ms) { log.push("wait " + ms); return true; },
      wakeFD() { throw Error("unexpected worker connection"); },
      step() { log.push("step"); return false; },
    }, () => log.push("dispatch"), () => { log.push("close"); stop(); done.resolve(); }, done.reject);
    await done.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(log).toEqual(["wait 16", "step", "close"]);
  });
} else {
  const { symbols } = dlopen("/usr/lib/libSystem.B.dylib", {
    socketpair: { args: ["i32", "i32", "i32", "ptr"], returns: "i32" },
  });
  const fds = new Int32Array(2);
  if (symbols.socketpair(1, 1, 0, fds)) throw Error("socketpair failed");
  const wake = () => writeSync(fds[1], Buffer.of(1));
  let steps = 0;
  const stop = startScheduler(Bun.isMainThread, {
    wait() { throw Error("unexpected worker wait"); },
    wakeFD() { return fds[0]; },
    step() { postMessage("step"); return ++steps < 3; },
  }, () => {
    postMessage("dispatch");
    wake();
    if (steps === 1) throw Error("handler error");
  }, () => {
    postMessage("close");
    stop();
    closeSync(fds[1]);
  }, error => postMessage((error as Error).message));
  setTimeout(() => { postMessage("timer"); wake(); }, 25);
}
