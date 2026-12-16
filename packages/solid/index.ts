import { openRuntime, type WindowOptions } from "@glasswave/core";
import { createMemo } from "./client";
import { createRoot, type View } from "./src/renderer";

export * from "./src/components";
export * from "./src/list";
export { createRoot, type View };
export type { JSX } from "./jsx-runtime";
export { bridgeStats } from "@glasswave/core";
export type { CommitStats, Instance, MetalProps, Style, Wave, WebProps, WindowOptions } from "@glasswave/core";

// Helpers emitted by babel-preset-solid in universal mode.
export { createComponent, createRenderEffect as effect, mergeProps } from "./client";
export const memo = <T>(read: () => T) => createMemo(() => read());

export function openWindow(options: WindowOptions) {
  return openRuntime(options, createRoot, "solid");
}

export function runApp(options: WindowOptions, factory: View) {
  const app = openWindow(options);
  app.render(factory);
  return app;
}

export * from "./session";
