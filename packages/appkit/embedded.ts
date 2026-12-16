import { createViewRoot, type View } from "@foreign-views/core";
import { registerPanel, type PanelOptions } from "@foreign-views/core/embedded";

export interface EmbeddedView<State> {
  view: View;
  update(input: State): void;
  dispose?(): void;
}

/** Construct once, then update the retained controls when Swift sends new input. */
export function embed<State, Message>(
  build: (initial: State, send: (message: Message) => void) => EmbeddedView<State>,
  options?: PanelOptions,
) {
  registerPanel<State, Message, View>(createViewRoot, (input, send, render) => {
    const panel = build(input, send);
    try { render(panel.view); }
    catch (error) { panel.dispose?.(); throw error; }
    return panel;
  }, options);
}
