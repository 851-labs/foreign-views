import { expect, test } from "bun:test";
import { describe as compile, MeshGradient, Slider, type View, type UIEvent } from "../ui";
import { screen } from "../main";
import { hybrid } from "../examples/hybrid";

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

test("Glasswave has no web content and dispatches native input back to TypeScript", () => {
  const start = inspect(screen);
  expect(start.nodes.some(n => n.kind === "web")).toBe(false);
  expect(start.labels()).toContain("0");
  start.event("Increase", "press");
  start.event("Your name", "change", "Joël 🌊");
  start.event("Your name", "submit");
  start.event("Sunset backdrop", "change", true);
  start.event("Demo volume", "change", 0.64);
  const next = inspect(screen);
  expect(next.labels()).toContain("1");
  expect(next.labels()).toContain("Hello, Joël 🌊!");
  expect(next.labels()).toContain("64%");
  expect(next.nodes.filter(n => n.kind === "mesh")[1].props.opacity).toBe(1);
  const fieldID = (nodes: Wire[]) => nodes.find(n => n.kind === "field")!.id;
  expect(fieldID(start.nodes)).toBe(fieldID(next.nodes));
  next.event("Your name", "change", "");
  next.event("Decrease", "press");
  next.event("Say hello", "press");
  expect(inspect(screen).labels()).toContain("Hello from Bun!");
  expect(inspect(screen).labels()).toContain("0");
});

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
