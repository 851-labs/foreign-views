import { openRuntime, type WindowOptions } from "@foreign-views/core";
import type { ReactNode } from "react";
import { createRoot } from "./reconciler";

export { hostComponent, nativeComponent } from "./components";
export { createRoot };
export { bridgeStats, type CommitStats, type NativeHandle, type Style, type WindowOptions } from "@foreign-views/core";

export function openWindow(options: WindowOptions) {
  return openRuntime(options, createRoot, "react");
}

export function runApp(options: WindowOptions, node: ReactNode) {
  const app = openWindow(options);
  app.render(node);
  return app;
}

export * from "./session";
export type { AppCommand, AppMenu, MenuBar, NativeEdit } from "@foreign-views/core";
