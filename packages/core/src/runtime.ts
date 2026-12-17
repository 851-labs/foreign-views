import type { WindowOptions } from "./components";
import type { HostTree, Input, Submit } from "./tree";
import type { startInspector } from "./inspect";
import { openServices } from "./services";
import { EventID } from "./schema";
import { runHost, startScheduler } from "./scheduler";

export interface RendererRoot<View> {
  tree: HostTree;
  render(view: View): void;
  dispatch(events: Input[]): void;
  unmount(): void;
}

const metrics = { commits: 0, bytes: 0, commands: 0, nodes: 0, encodeMs: 0, nativeMs: 0 };
export function bridgeStats() { return { ...metrics }; }

/** Call inside launch() to choose an optional component before building a view. */
export function nativeCapabilities() {
  const { capabilities } = require("./native") as typeof import("./native");
  return capabilities();
}

/**
 * Call once at the entry point. AppKit owns the main thread, and a Bun
 * worker runs this entry again and invokes main. Keep side effects inside it.
 */
export function launch(main: () => unknown) {
  return runHost(Bun.isMainThread, () => {
    const { openLibrary } = require("./native") as typeof import("./native");
    return openLibrary().symbols;
  }, main);
}

function errorMessage(error: unknown) {
  // Renderer callbacks can throw arbitrary values, including objects with no
  // string conversion. Reporting them must be safe inside a native callback.
  try { return String(error instanceof Error ? error.stack ?? error.message : error); }
  catch { return "Unable to format the renderer error."; }
}

export function openRuntime<View>(
  options: WindowOptions,
  createRoot: (submit: Submit, report: (error: unknown) => void) => RendererRoot<View>,
  renderer: string,
) {
  const { openNative } = require("./native") as typeof import("./native");
  const inspect = process.env.NODE_ENV !== "production" && process.env.FOREIGN_VIEWS_INSPECT === "1" &&
    !import.meta.dir.startsWith("/$bunfs/");
  const native = openNative(options, inspect);
  let inspector: ReturnType<typeof startInspector>;
  let stopped = false;
  const report = (error: unknown) => {
    const message = errorMessage(error);
    if (message) {
      inspector?.error();
      console.error(message);
    }
    native.report(message);
  };
  let root: RendererRoot<View>;
  let services: ReturnType<typeof openServices>;
  let stop: () => void;
  try {
    root = createRoot(native.submit, report);
    services = openServices(native.submit);
    if (inspect) {
      const service = require("./inspect") as typeof import("./inspect");
      inspector = service.startInspector({ tree: root.tree, dispatch: root.dispatch, renderer, title: options.title,
        geometry: native.geometry });
    }
    root.tree.onCommit = (s, packet, lifetime) => {
      metrics.commits++;
      metrics.nodes = s.nodes;
      metrics.commands += s.commands;
      metrics.bytes += s.bytes;
      metrics.encodeMs += s.encodeMs;
      metrics.nativeMs += s.nativeMs;
      inspector?.commit(s, packet, lifetime);
      if (process.env.FOREIGN_VIEWS_TRACE) console.log("commit", JSON.stringify(s));
    };
    stop = startScheduler(Bun.isMainThread, native, dispatch, close, report);
    // A direct quit runs inside an FFI callback. Return to Swift so AppKit
    // can finish termination without freeing the executing callback.
    native.beforeDirectQuit(unmountSafely);
  } catch (error) {
    // Report renderer teardown failures separately from the startup error.
    try { unmountSafely(); } finally { native.close(); }
    throw error;
  }

  function dispatch() {
    const start = inspector ? performance.now() : 0;
    const events = native.events();
    try {
      if (events) {
        const input = events.some(e => e.event === EventID.serviceReply)
          ? events.filter(e => !services.receive(e)) : events;
        if (!input.length) return;
        if (inspector) inspector.dispatch(input);
        else root.dispatch(input);
      }
    } finally {
      if (inspector) {
        const elapsed = performance.now() - start;
        inspector.frame(elapsed);
      }
    }
  }

  function unmount() {
    if (stopped) return;
    stopped = true;
    stop?.();
    services?.close();
    inspector?.close();
    root?.unmount();
  }
  function unmountSafely() {
    try { unmount(); } catch (error) { report(error); }
  }
  function close() {
    if (stopped) return;
    try { unmount(); }
    finally { native.close(); }
    process.exit(0);
  }
  return { render: root.render, close, report };
}
