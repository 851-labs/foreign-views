import { openRuntime, type WindowOptions } from "@foreign-views/core";
import { createMemo } from "./client";
import { createRoot, type View } from "./renderer";

export {
  nativeComponent, VStack, HStack, ZStack, FixedRows, ScrollView, Action, Spacer, Divider, Text,
  Symbol, Image, Button, Menu, TextField, Toggle, Slider, MeshGradient, LinearGradient, MetalView, WebView,
} from "./components";
export * from "./list";
export * from "./navigation";
export { createRoot, type View };
export type { JSX } from "./jsx-runtime";
export { bridgeStats } from "@foreign-views/core";
export type { CommitStats, NativeHandle, Instance, MetalProps, Style, Wave, WebProps, WindowOptions } from "@foreign-views/core";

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
export type { AppCommand, AppMenu, MenuBar, NativeEdit } from "@foreign-views/core";
