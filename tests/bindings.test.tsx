import { expect, test } from "bun:test";
import { Fragment } from "react";
import { Button, List, Text, VStack, createRoot } from "@foreign-views/react";
import { Text as SolidText, createRoot as solidRoot } from "@foreign-views/solid";
import {
  batchBindings, binding, EventID, HostTree, Instance, fieldID, signal, type BoundText,
} from "@foreign-views/core";
import { mount } from "./harness";

function store<T>(initial: T) {
  let value = initial;
  const watchers = new Set<() => void>();
  let starts = 0, stops = 0;
  const source = binding(() => value, notify => {
    starts++;
    watchers.add(notify);
    return () => { stops++; watchers.delete(notify); };
  });
  return {
    source, watchers, starts: () => starts, stops: () => stops,
    set(next: T) { value = next; for (const notify of watchers) notify(); },
  };
}

test("multiple writes update a mounted Text once without re-rendering any components", async () => {
  let renders = 0, projections = 0;
  const reading = signal(-78);
  const level = reading.map(value => {
    projections++;
    return { text: value, color: value < -85 ? 0xff0080 : 0x00aaff };
  });
  function Meter() {
    renders++;
    return <VStack><Text size={12} mono bind={level}/><Text>Static</Text></VStack>;
  }
  expect(projections).toBe(0);
  const app = mount(<Meter/>);
  const node = app.nodes("text")[0];
  try {
    expect(node.sent).toEqual({ size: 12, mono: true, text: "-78", color: 0x00aaff });
    expect(projections).toBe(1);
    reading.set(-79);
    reading.set(-80);
    reading.set(-90);
    expect(app.commits).toHaveLength(1);
    await Promise.resolve();
    expect(node.sent).toEqual({ size: 12, mono: true, text: "-90", color: 0xff0080 });
    expect(app.commits).toHaveLength(2);
    expect(app.commits[1]).toMatchObject({ commands: 1, properties: 2, nodes: 3 });
    expect(new DataView(app.packets[1].buffer).getUint32(9, true)).toBe(node.id);
    expect(renders).toBe(1);
    expect(projections).toBe(2);
    reading.set(-90);
    await Promise.resolve();
    expect(projections).toBe(2);
    expect(app.commits).toHaveLength(2);
  } finally { app.unmount(); }
  reading.set(-89);
  await Promise.resolve();
  expect(projections).toBe(2);
});

test("a synchronous nested batch patches each bound instance once, including across roots", async () => {
  const source = signal(1);
  const app = mount(<VStack><Text bind={source}/><Text bind={source} color={0xababab}/></VStack>);
  const solid = solidRoot(() => {});
  solid.render(() => SolidText({ bind: source }));
  try {
    const result = batchBindings(() => {
      source.set(2);
      batchBindings(() => { source.set(3); });
      expect(app.commits).toHaveLength(1);
      source.set(4);
      return source.get();
    });
    expect(result).toBe(4);
    expect(app.commits[1]).toMatchObject({ commands: 2, properties: 2 });
    expect(app.labels()).toEqual(["4", "4"]);
    expect(solid.tree.root.children[0].sent.text).toBe("4");
    expect(() => batchBindings(() => { source.set(5); throw Error("stop"); })).toThrow("stop");
    expect(app.labels()).toEqual(["5", "5"]);
    await Promise.resolve();
    expect(app.commits).toHaveLength(3);
  } finally { app.unmount(); solid.unmount(); }
});

test("a source swap with equal values needs no packet and ignores a queued obsolete notification", async () => {
  const a = store(1), b = store(1);
  const app = mount(<Text bind={a.source} />);
  try {
    const notify = [...a.watchers][0];
    app.render(<Text bind={a.source} />);
    expect(a.starts()).toBe(1);
    a.set(99);
    app.render(<Text bind={b.source} />);
    expect(a.stops()).toBe(1);
    expect(b.starts()).toBe(1);
    expect(app.commits).toHaveLength(1);
    notify();
    b.set(2);
    await Promise.resolve();
    expect(app.labels()).toEqual(["2"]);
    expect(app.commits).toHaveLength(2);
    app.render(<Text>2</Text>);
    expect(b.stops()).toBe(1);
    b.set(3);
    await Promise.resolve();
    expect(app.commits).toHaveLength(2);
  } finally { app.unmount(); }
});

test("a single source can feed two readers, move keyed rows and drop a pending edit with its row", async () => {
  const current = store(7);
  const rows = (ids: string[]) => <VStack>{ids.map(id =>
    <Fragment key={id}><VStack><Text bind={current.source}/></VStack></Fragment>)}</VStack>;
  const app = mount(rows(["a", "b"]));
  try {
    const [a, b] = app.tree.root.children[0].children;
    expect(current.watchers.size).toBe(2);
    app.render(rows(["b", "a"]));
    expect(app.tree.root.children[0].children).toEqual([b, a]);
    expect(current.starts()).toBe(2);
    expect(current.stops()).toBe(0);
    current.set(8);
    app.render(rows(["a"]));
    expect(app.commits.at(-1)).toMatchObject({ commands: 2, properties: 1 });
    expect(current.watchers.size).toBe(1);
    expect(app.tree.mounted.has(b.children[0].id)).toBeFalse();
    expect(a.children[0].sent.text).toBe("8");
    current.set(9);
  } finally { app.unmount(); }
  expect(current.watchers.size).toBe(0);
  await Promise.resolve();
  expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 0, nodes: 0 });
});

test("scrolling a windowed list subscribes only to visible rows and keeps overlapping readers", () => {
  const sources = Array.from({length: 1000}, (_, i) => store(i));
  const app = mount(<List data={sources} rowHeight={24} keyOf={s => s.source.get()}>
    {s => <Text bind={s.source}/>}
  </List>);
  try {
    expect(sources.reduce((n, s) => n + s.watchers.size, 0)).toBe(64);
    app.send(app.nodes("list")[0], "range", 32, 64);
    expect(sources[3].watchers.size).toBe(0);
    expect(sources[60].starts()).toBe(1);
    expect(sources[72].starts()).toBe(1);
    batchBindings(() => { sources[3].set(8000); sources[72].set(9000); });
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    expect(app.labels()).toContain("9000");
    expect(app.labels()).not.toContain("8000");
  } finally { app.unmount(); }
  expect(sources.every(s => s.watchers.size === 0)).toBeTrue();
});

test("static fields survive signal writes and removing optional bound properties sends clear tags", () => {
  const source = signal<BoundText>({ text: "A", color: 0x00ffff, opacity: 0.3 });
  const app = mount(<Text size={12} digits bind={source}/>);
  try {
    app.render(<Text size={14} digits bind={source}/>);
    batchBindings(() => source.set("A"));
    expect(app.nodes("text")[0].sent).toEqual({ size: 14, digits: true, text: "A" });
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 2, bytes: 16 });
    expect([...app.packets.at(-1)!.slice(14)]).toEqual([
      128 | fieldID.get("color")!, 128 | fieldID.get("opacity")!,
    ]);
    batchBindings(() => source.set({text: "", color: 0, opacity: 0}));
    expect(app.nodes("text")[0].sent).toMatchObject({text: "", color: 0, opacity: 0});
  } finally { app.unmount(); }
});

test("conflicting writers or bad output leave the last accepted value in place until a valid update", () => {
  const source = signal<BoundText>("old");
  const app = mount(<Text color={0x444444} bind={source}/>);
  try {
    batchBindings(() => source.set({ text: "bad", color: 0x444444 }));
    batchBindings(() => source.set({ text: "bad", opacity: NaN }));
    batchBindings(() => source.set({ text: "bad", html: "ignored" } as BoundText));
    expect(app.errors.map(String).join(" ")).toContain("Two writers for Text.color");
    expect(app.errors.map(String).join(" ")).toContain("Invalid bound Text.opacity");
    expect(app.errors.map(String).join(" ")).toContain("Unsupported bound Text property");
    expect(app.nodes("text")[0].sent.text).toBe("old");
    expect(app.commits).toHaveLength(1);
    batchBindings(() => source.set("valid"));
    expect(app.nodes("text")[0].sent).toEqual({text: "valid", color: 0x444444});
    expect(app.commits.at(-1)).toMatchObject({commands: 1, properties: 1});
  } finally { app.unmount(); }
  const errors: unknown[] = [];
  const tree = new HostTree(() => {}, e => errors.push(e));
  tree.root.add(new Instance(tree, "text", { children: "bad", bind: source }));
  tree.flush();
  expect(String(errors[0])).toContain("both children");
  expect(tree.mounted.size).toBe(1);
});

test("a rejected mount waits to subscribe and every rejected patch retries the latest snapshot", async () => {
  const reading = store(1);
  let fail = true, accepted = 0;
  const errors: unknown[] = [];
  const root = createRoot(() => {
    if (fail) throw Error("rejected");
    accepted++;
  }, e => errors.push(e));
  root.render(<Text bind={reading.source}/>);
  expect(reading.starts()).toBe(0);
  expect(root.tree.mounted.size).toBe(1);
  reading.set(2);
  fail = false;
  root.tree.flush();
  const node = root.tree.root.children[0];
  expect(node.sent.text).toBe("2");
  expect(reading.starts()).toBe(1);
  fail = true;
  batchBindings(() => reading.set(3));
  expect(node.sent.text).toBe("2");
  expect(errors).toHaveLength(2);
  await Promise.resolve();
  expect(errors).toHaveLength(2);
  fail = false;
  batchBindings(() => reading.set(4));
  expect(node.sent.text).toBe("4");
  expect(accepted).toBe(2);
  expect(reading.starts()).toBe(1);
  root.unmount();
  expect(reading.stops()).toBe(1);
});

test("writes during submit and synchronous subscribe are recovered without re-entering the bridge", async () => {
  const value = signal(0);
  const data = binding(value.get, notify => { notify(); return value.subscribe(notify); });
  let submits = 0, inSubmit = false;
  const errors: unknown[] = [];
  const root = createRoot(() => {
    expect(inSubmit).toBeFalse();
    inSubmit = true;
    if (++submits <= 2) value.set(submits);
    inSubmit = false;
  }, e => errors.push(e));
  root.render(<Text bind={data}/>);
  await Promise.resolve();
  await Promise.resolve();
  expect(root.tree.root.children[0].sent.text).toBe("2");
  expect(errors).toEqual([]);
  expect(submits).toBe(3);
  root.unmount();
});

test("ordered press events observe earlier writes and publish the current reading before dispatch returns", async () => {
  const counter = signal(0);
  const log: number[] = [];
  const app = mount(<VStack>
    <Button label="Add" onPress={() => { log.push(counter.get()); counter.set(counter.get() + 1); }}/>
    <Text bind={counter}/>
  </VStack>);
  try {
    const event = {id: app.control("Add").id, event: EventID.press, number: 0, text: ""};
    app.dispatch([event, event, event]);
    expect(log).toEqual([0, 1, 2]);
    expect(app.labels()).toEqual(["3"]);
    expect(app.commits).toHaveLength(4);
    await Promise.resolve();
    expect(app.commits).toHaveLength(4);
  } finally { app.unmount(); }
});

test("a rejected source replacement retries on its own next notification and releases the old reader", () => {
  let reject = false;
  const a = store("first"), b = store("second");
  const errors: unknown[] = [];
  const root = createRoot(() => { if (reject) throw Error("reject"); }, e => errors.push(e));
  try {
    root.render(<Text bind={a.source}/>);
    const node = root.tree.root.children[0];
    reject = true;
    root.render(<Text bind={b.source}/>);
    expect(node.sent.text).toBe("first");
    expect(a.watchers.size).toBe(0);
    expect(b.watchers.size).toBe(1);
    reject = false;
    batchBindings(() => a.set("obsolete"));
    expect(node.sent.text).toBe("first");
    batchBindings(() => b.set("third"));
    expect(node.sent.text).toBe("third");
    expect(b.starts()).toBe(1);
    expect(errors.map(String)).toEqual(["Error: reject"]);
  } finally { root.unmount(); }
  expect(b.watchers.size).toBe(0);
});
