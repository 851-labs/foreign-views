import { clearTimers, fire, host, report } from "./environment";
import { nativeCapabilities, record } from "./runtime";
import { openServices } from "../services";
import { requireNativeViews, type NativeRequirement } from "../modules";
import { version } from "../schema";
import type { Submit } from "../tree";
import type { RendererRoot } from "../runtime";

export type Factory<Node> = (submit: Submit, report: (error: unknown) => void) => RendererRoot<Node>;

/** Both kinds of JavaScriptCore program have one root, one service client
 * and one event stream. Only a Swift-owned panel receives input updates. */
export function connect<Node>(
  create: Factory<Node>,
  requires: readonly NativeRequirement[] = [],
  panel?: { update(json: string): void; dispose(): void },
) {
  if (!host || (panel ? host.open : !host.open || !host.close)) {
    throw Error(panel ? "Use bun run embed and load this entry with ForeignView in Swift"
      : "Use bun run build --jsc for a standalone window");
  }
  if (host.schema !== version) throw Error("Native view schema mismatch. Rebuild the TypeScript bundle.");
  if ((globalThis as any).__foreignPanel) throw Error("Register only one root per entry");
  requireNativeViews(requires, nativeCapabilities());

  let stopped = false;
  const submit: Submit = packet => {
    if (stopped && panel) return;
    const reason = host.submit(packet);
    if (reason) throw Error(reason);
  };
  const root = create(submit, report);
  const services = openServices(submit);
  root.tree.onCommit = host.trace
    ? stats => { record(stats); host.trace!(JSON.stringify(stats)); }
    : record;
  (globalThis as any).__foreignPanel = {
    update(json: string) { if (!stopped) panel?.update(json); },
    event(id: number, event: number, number: number, second: number, text: string) {
      const input = { id, event, number, second, text };
      if (!stopped && !services.receive(input)) root.dispatch([input]);
    },
    fire,
    dispose() {
      if (stopped) return;
      stopped = true;
      services.close();
      try { panel?.dispose(); }
      finally {
        try { root.unmount(); }
        finally { clearTimers(); }
      }
    },
  };
  return root.render;
}
