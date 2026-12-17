import { closeSync } from "node:fs";

interface Host {
  ui_wait(milliseconds: number): number;
  ui_request_close(): number;
}

interface NativeLoop {
  wait(milliseconds: number): boolean;
  wakeFD(): number;
  step(): boolean;
}

// The same entry works from source and inside a Bun standalone executable.
// The app's JS, timers and watchers all run on the worker. Only the small
// launcher on the process main thread waits inside AppKit.
export function runHost(mainThread: boolean, open: () => Host, main: () => unknown) {
  if (!mainThread) return main();
  const ui = open();
  const worker = new Worker(Bun.main, { argv: process.argv.slice(2), name: "Foreign Views" });
  worker.addEventListener("close", event => process.exit(event.code));
  worker.onerror = event => {
    console.error(event.message);
    process.exit(1);
  };

  const quit = () => {
    if (!ui.ui_request_close()) process.exit(0); // still loading
    // A stuck JS handler must not keep the process alive after SIGTERM.
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once("SIGINT", quit);
  process.once("SIGTERM", quit);

  function wait() {
    // Input wakes AppKit immediately. Bound the wait only to service process
    // signals and worker termination if neither generates a native event.
    if (ui.ui_wait(500)) setImmediate(wait);
  }
  setImmediate(wait);
}

export function startScheduler(
  mainThread: boolean,
  native: NativeLoop,
  dispatch: () => void,
  close: () => void,
  report: (error: unknown) => void,
): () => void {
  let stopped = false;
  function drain() {
    if (!native.step()) return close();
    try { dispatch(); } catch (error) { report(error); }
  }

  // A caller can also open a window directly from a main-thread script.
  // Share that thread with Bun, limiting each idle wait to one 60 Hz frame.
  if (mainThread) {
    function wait() {
      if (stopped) return;
      if (!native.wait(16)) return close();
      drain();
      if (!stopped) next = setImmediate(wait);
    }
    let next = setImmediate(wait);
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
    return () => {
      stopped = true;
      clearImmediate(next);
      process.off("SIGINT", close);
      process.off("SIGTERM", close);
    };
  }

  const fd = native.wakeFD();
  if (fd < 0) throw Error("Failed to connect to the Foreign Views event queue");
  // A byte means one or more events are pending. ui_step takes the whole
  // batch, then the renderer can dispatch without reentering a native setter.
  async function listen() {
    try {
      for await (const _ of Bun.file(fd).stream()) {
        if (stopped) break;
        drain();
        if (stopped) break;
      }
    } catch (error) {
      if (!stopped) report(error);
    } finally {
      closeSync(fd);
      if (!stopped) close();
    }
  }
  void listen();
  // ui_close closes the native writer, unblocking any pending read.
  return () => { stopped = true; };
}
