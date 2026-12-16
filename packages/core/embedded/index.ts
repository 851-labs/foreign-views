import { clearTimers, fire, host, report } from "./environment";
import { nativeCapabilities, record } from "./runtime";
import { openServices } from "../services";
import { requireNativeViews, type NativeRequirement } from "../modules";
import { version } from "../schema";
import type { Submit } from "../tree";
import type { RendererRoot } from "../runtime";

export interface PanelProps<State, Message> {
  readonly input: State;
  send(message: Message): void;
}
export type PanelOptions = { requires?: readonly NativeRequirement[] };
type Driver<State> = { update(input: State): void; dispose?(): void };

/** One private VM and native tree per mount. Do not send messages from
 * top-level code or runApp here. Swift controls the lifetime. */
export function registerPanel<State, Message, Node>(
  create: (submit: Submit, report: (error: unknown) => void) => RendererRoot<Node>,
  start: (input: State, send: (message: Message) => void, render: (tree: Node) => void) => Driver<State>,
  options: PanelOptions = {},
) {
  if (!host) throw Error("Use bun run embed and load this entry with ForeignView in Swift");
  if (host.schema !== version) throw Error("Embedded view schema mismatch. Rebuild the TypeScript bundle.");
  if ((globalThis as any).__foreignPanel) throw Error("Register only one embedded view per entry");
  requireNativeViews(options.requires ?? [], nativeCapabilities());

  let stopped = false;
  let driver: Driver<State> | undefined;
  const submit: Submit = packet => {
    if (stopped) return;
    const reason = host.submit(packet);
    if (reason) throw Error(reason);
  };
  const root = create(submit, report);
  const services = openServices(submit);
  root.tree.onCommit = record;
  function send(message: Message) {
    if (stopped) return;
    const encoded = JSON.stringify(message, (_, value) => {
      if (typeof value === "number" && !Number.isFinite(value)) throw TypeError("Expected a finite number");
      return value;
    });
    if (typeof encoded !== "string") throw TypeError("Expected a JSON message");
    host.send(encoded);
  }
  (globalThis as any).__foreignPanel = {
    update(json: string) {
      const input: State = JSON.parse(json);
      if (driver) driver.update(input);
      else driver = start(input, send, root.render);
    },
    event(id: number, event: number, number: number, second: number, text: string) {
      const input = { id, event, number, second, text };
      if (!stopped && !services.receive(input)) root.dispatch([input]);
    },
    fire,
    dispose() {
      if (stopped) return;
      stopped = true;
      services.close();
      try { driver?.dispose?.(); }
      finally {
        try { root.unmount(); }
        finally { driver = undefined; clearTimers(); }
      }
    },
  };
}
