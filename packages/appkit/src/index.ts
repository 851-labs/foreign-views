import { createViewRoot, launch, openRuntime, type View, type WindowOptions } from "@foreign-views/core";

export { View, ModuleView, SlottedView, batch, launch, bridgeStats, defineNativeView } from "@foreign-views/core";
export { nativeCapabilities, supportsNativeView, type NativeCapability } from "@foreign-views/core";
export type { NativeProps, NativeLayout, NativeDefinition, NativeSlots, NativeCommand, NativeHandle, TextEdit, WindowOptions } from "@foreign-views/core";
export * from "./controls";
export * from "./navigation";
export * from "./table";
export * from "./summary-list";
export * from "./paged";
export { createHotState, onHotDispose } from "./session";

/** Create the window on the worker inside launch(). One window per process. */
export class NSWindow {
  private runtime;
  private content?: View;
  constructor(options: WindowOptions) {
    this.runtime = openRuntime({ ...options, host: options.host ?? "appkit" }, createViewRoot, "typescript");
  }
  get contentView(): View | undefined { return this.content; }
  set contentView(view: View) {
    this.runtime.render(view);
    this.content = view;
  }
  close() { this.runtime.close(); }
}

export function runApp(options: WindowOptions, build: () => View) {
  return launch(() => {
    const view = build();
    const window = new NSWindow(options);
    window.contentView = view;
    return window;
  });
}
export type { AppCommand, AppMenu, MenuBar, NativeEdit } from "@foreign-views/core";
