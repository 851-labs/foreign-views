import type { ReactNode } from "react";
import type { WindowOptions } from "./components";
import { createRoot } from "./reconciler";
import { openNative } from "./native";
import type { CommitStats } from "./tree";

export * from "./components";
export * from "./list";
export type { CommitStats } from "./tree";

let metrics = { commits: 0, bytes: 0, commands: 0, nodes: 0, encodeMs: 0, nativeMs: 0 };
export function bridgeStats() { return { ...metrics }; }

export function openWindow(options: WindowOptions) {
  const native = openNative(options);
  let stopped = false;
  const report = (error: unknown) => {
    const message = error instanceof Error ? error.stack ?? error.message : String(error);
    if (message) console.error(message);
    native.report(message);
  };
  const root = createRoot(native.submit, report);
  root.tree.onCommit = (s: CommitStats) => {
    metrics.commits++;
    metrics.nodes = s.nodes;
    metrics.commands += s.commands;
    metrics.bytes += s.bytes;
    metrics.encodeMs += s.encodeMs;
    metrics.nativeMs += s.nativeMs;
    if (process.env.GLASSWAVE_TRACE) console.log("commit", JSON.stringify(s));
  };
  const pump = setInterval(() => {
    if (!native.step()) return close();
    const events = native.events();
    if (events) {
      try { root.dispatch(events); } catch (error) { report(error); }
    }
  }, 8);

  function close() {
    if (stopped) return;
    stopped = true;
    clearInterval(pump);
    root.unmount();
    native.close();
    process.exit(0);
  }
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
  return { render: root.render, close, report };
}

export function runApp(options: WindowOptions, node: ReactNode) {
  const app = openWindow(options);
  app.render(node);
  return app;
}
