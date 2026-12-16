import { registerPanel, type PanelOptions, type PanelProps } from "@foreign-views/core/embedded";
import { createComponent, createSignal } from "./client";
import { createRoot, type View } from "./src/renderer";
import type { JSX } from "./jsx-runtime";

/** Read props.input from a reactive expression to track Swift changes. */
export function embed<State, Message>(
  component: (props: PanelProps<State, Message>) => JSX.Element, options?: PanelOptions,
) {
  registerPanel<State, Message, View>(createRoot, (initial, send, render) => {
    const [read, set] = createSignal<State>(initial);
    render(() => createComponent(component, { get input() { return read(); }, send }));
    return { update(value) { set(() => value); } };
  }, options);
}
