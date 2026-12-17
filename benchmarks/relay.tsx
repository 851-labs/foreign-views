import { createRoot } from "@foreign-views/react";
import { EventID } from "@foreign-views/core";
import Relay from "../apps/relay/src/App";

export function measureRelay() {
  const results: {operation: string; ms: number; nodes: number; bytes: number}[] = [];
  let bytes = 0;
  const root = createRoot(b => { bytes += b.length; });
  function record(operation: string, action: () => void) {
    bytes = 0;
    const t = performance.now();
    action();
    const ms = performance.now()-t;
    results.push({operation,ms:+ms.toFixed(3),nodes:root.tree.mounted.size-1,bytes});
  }
  function tap(control: string, operation: string) {
    const item = [...root.tree.mounted.values()].find(n => n.props.label === control);
    if (!item) throw Error("Missing " + control);
    record(operation, () => root.dispatch([{id:item.id, event:EventID.press, number:0,text:""}]));
  }
  try {
    record("Initial mount, 1k", () => root.render(<Relay />));
    tap("10,000 satellites","Scale to 10k");
    tap("Change sort","Sort by altitude, windowed");
    tap("Change sort","Sort by name, windowed");
    tap("Change sort","Restore catalog order");
    const list = [...root.tree.mounted.values()].find(n => n.kind === "list")!;
    record("Jump to last page", () => root.dispatch([
      {id:list.id, event:EventID.range, number:9968, second:64, text:""}
    ]));
    tap("Orion-1250","Select last item");
    tap("Burst mode","Mount all rows");
    tap("Change sort","Sort by altitude, full");
    tap("Burst mode","Return to windowed rows");
  } finally { root.unmount(); }
  return results;
}
