import { createElement, type ComponentType, type ReactNode } from "react";
import { registerPanel, type PanelOptions, type PanelProps } from "@foreign-views/core/embedded";
import { createRoot } from "./reconciler";

export function embed<State, Message>(component: ComponentType<PanelProps<State, Message>>, options?: PanelOptions) {
  registerPanel<State, Message, ReactNode>(createRoot, (input, send, render) => {
    function update(input: State) { render(createElement(component, { input, send })); }
    update(input);
    return { update };
  }, options);
}
