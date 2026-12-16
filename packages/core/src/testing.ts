import type { RendererRoot } from "./runtime";
import { EventID, type Kind } from "./schema";
import type { CommitStats, Input, Instance, Submit } from "./tree";
export { createTestClock, type TestClock } from "./test-clock";

/** Build one input for a batch passed to the renderer's dispatch method. */
export function event(node: Instance, type: keyof typeof EventID, value: string | number | boolean = 0, second = 0): Input {
  return {
    id: node.id, event: EventID[type], second,
    number: typeof value === "string" ? 0 : Number(value),
    text: typeof value === "string" ? value : "",
  };
}

/** Run a renderer against an in-memory packet sink without opening a window. */
export function mountTestView<View>(
  createRoot: (submit: Submit, report: (error: unknown) => void) => RendererRoot<View>,
  view: View,
) {
  const commits: CommitStats[] = [];
  const packets: Uint8Array[] = [];
  const errors: unknown[] = [];
  // The encoder reuses its buffer on the next flush.
  const root = createRoot(bytes => packets.push(bytes.slice()), error => errors.push(error));
  root.tree.onCommit = stats => commits.push(stats);
  const nodes = (kind?: Kind) => [...root.tree.mounted.values()].filter(n => !kind || n.kind === kind);
  const labels = () => nodes("text").map(n => n.props.text);

  function control(label: string) {
    const node = nodes().find(n => n.props.label === label);
    if (!node) throw Error("Missing control " + label);
    return node;
  }

  function send(target: string | Instance, type: keyof typeof EventID, value?: string | number | boolean, second?: number) {
    const node = typeof target === "string" ? control(target) : target;
    if (node.tree !== root.tree) throw Error("Control belongs to a different test root");
    root.dispatch([event(node, type, value, second)]);
  }

  try {
    root.render(view);
    if (errors.length) throw errors[0];
  } catch (error) {
    root.unmount();
    throw error;
  }
  return { ...root, nodes, labels, control, send, commits, packets, errors };
}

// Creation order (and therefore numerical IDs) is renderer-specific. Walk the
// tree in layout order and keep every accepted native property and event name.
export function snapshot(node: Instance): unknown {
  return {
    kind: node.kind,
    props: { ...node.sent },
    events: Object.keys(node.input).filter(k => k.startsWith("on") && typeof node.input[k] === "function").sort(),
    children: node.children.map(snapshot),
  };
}
