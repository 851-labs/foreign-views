// Compatibility adapter for the original constructor-based UI. Both APIs
// share the React host, binary protocol, native renderer and event pump.
import { createElement, type ReactElement } from "react";
import { openWindow } from "@foreign-views/react";
import type { View, WindowOptions } from "./views";
export * from "./views";

export function runWindow(options: WindowOptions, body: () => View) {
  const app = openWindow(options);
  const convert = (node: View): ReactElement => {
    const props = { ...node.props };
    for (const event of ["press", "change", "submit"] as const) {
      const handle = node.events?.[event];
      if (handle) props["on" + event[0].toUpperCase() + event.slice(1)] = (value: unknown) => {
        handle(value);
        refresh();
      };
    }
    return createElement(node.kind, props, ...node.children.map(convert));
  };
  function refresh() { app.render(convert(body())); }
  refresh();
  return { refresh, close: app.close };
}
