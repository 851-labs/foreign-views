import { connect, type Factory } from "./connect";
import { host } from "./environment";
import type { NativeRequirement } from "../modules";

export interface PanelProps<State, Message> {
  readonly input: State;
  send(message: Message): void;
}
export type PanelOptions = { requires?: readonly NativeRequirement[] };
type Driver<State> = { update(input: State): void; dispose?(): void };

/** One private VM and native tree per mount. Do not send messages from
 * top-level code or runApp here. Swift controls the lifetime. */
export function registerPanel<State, Message, Node>(
  create: Factory<Node>,
  start: (input: State, send: (message: Message) => void, render: (tree: Node) => void) => Driver<State>,
  options: PanelOptions = {},
) {
  let stopped = false;
  let driver: Driver<State> | undefined;
  function send(message: Message) {
    if (stopped) return;
    const encoded = JSON.stringify(message, (_, value) => {
      if (typeof value === "number" && !Number.isFinite(value)) throw TypeError("Expected a finite number");
      return value;
    });
    if (typeof encoded !== "string") throw TypeError("Expected a JSON message");
    host.send(encoded);
  }
  const render = connect(create, options.requires, {
    update(json) {
      const input: State = JSON.parse(json);
      if (driver) driver.update(input);
      else driver = start(input, send, render);
    },
    dispose() {
      stopped = true;
      try { driver?.dispose?.(); }
      finally { driver = undefined; }
    },
  });
}
