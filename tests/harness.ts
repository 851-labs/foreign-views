import type { ReactNode } from "react";
import { createRoot } from "../sdk/reconciler";
import { EventID, type Kind } from "../sdk/schema";
import type { CommitStats, Instance } from "../sdk/tree";

export function mount(element: ReactNode) {
  const commits: CommitStats[] = [];
  const packets: Uint8Array[] = [];
  const errors: unknown[] = [];
  const root = createRoot(bytes => packets.push(bytes.slice()), e => errors.push(e));
  root.tree.onCommit = s => commits.push(s);
  const nodes = (kind?: Kind) => [...root.tree.mounted.values()].filter(n => !kind || n.kind === kind);
  const labels = () => nodes("text").map(n => n.props.text);
  function control(label: string) {
    const node = nodes().find(n => n.props.label === label);
    if (!node) throw Error("Missing control " + label);
    return node;
  }
  function send(target: string | Instance, event: keyof typeof EventID, value?: string | number | boolean, second?: number) {
    const { id } = typeof target === "string" ? control(target) : target;
    root.dispatch([{ id, event: EventID[event], number: typeof value === "number" ? value : Number(!!value),
      text: typeof value === "string" ? value : "", second }]);
  }
  root.render(element);
  if (errors.length) throw errors[0];
  return { ...root, nodes, labels, control, send, commits, packets, errors };
}
