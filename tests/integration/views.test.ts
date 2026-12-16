import { expect, test } from "bun:test";
import { describe as compile, MeshGradient, Slider, type View, type UIEvent } from "../../ui";
import { hybrid } from "../../examples/hybrid";

type Wire = { id: string; kind: string; props: Record<string, unknown>; children: Wire[] };
function inspect(render: () => View) {
  const snapshot = compile(render());
  const nodes: Wire[] = [];
  function visit(node: Wire) {
    nodes.push(node);
    node.children.forEach(visit);
  }
  visit(JSON.parse(JSON.stringify(snapshot.tree)));
  const labels = () => nodes.map(n => n.props.text);
  function event(label: string, event: UIEvent["event"], value?: unknown) {
    const node = nodes.find(n => n.props.label === label);
    if (!node) throw Error("Missing control " + label);
    snapshot.dispatch({ id: node.id, event, value });
  }
  return { nodes, labels, event };
}

test("native controls update just the hybrid chart and its label", () => {
  const start = inspect(hybrid);
  const web = (nodes: Wire[]) => nodes.filter(n => n.kind === "web");
  expect(web(start.nodes)).toHaveLength(1);
  expect(web(start.nodes)[0].props.html).toContain("3 cycles, harmonics on");
  start.event("Harmonics", "change", false);
  start.event("More cycles", "press");
  const next = inspect(hybrid);
  expect(web(next.nodes)[0].props.html).toContain("4 cycles, harmonics off");
  expect(next.labels()).toContain("4 cycles");
});

test("invalid mesh and slider ranges fail before crossing FFI", () => {
  expect(() => MeshGradient({ columns: 2, points: [], colors: [] })).toThrow();
  expect(() => Slider("Test", 2, () => {})).toThrow();
});
