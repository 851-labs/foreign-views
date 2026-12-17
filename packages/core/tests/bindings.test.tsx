import { expect, test } from "bun:test";
import { batchBindings, binding, HostTree, Instance, signal } from "@foreign-views/core";
import { Text, VStack } from "@foreign-views/swiftui/react";
import { mount as mountReact } from "@foreign-views/react/testing";
import { Text as SolidText } from "@foreign-views/swiftui/solid";
import { mount as mountSolid } from "@foreign-views/solid/testing";

test("a Text binding cannot share a label with children", () => {
  const source = signal("valid");
  const errors: unknown[] = [];
  const tree = new HostTree(() => {}, e => errors.push(e));
  tree.root.add(new Instance(tree, "text", { children: "bad", bind: source }));
  tree.flush();
  expect(String(errors[0])).toContain("both children");
  expect(tree.mounted.size).toBe(1);
});

test("invalid Text sources cannot replace a working root or leak a subscription", () => {
  let packets = 0;
  const tree = new HostTree(() => { packets++; }, error => { throw error; });
  const source = signal("original");
  const original = new Instance(tree, "text", { bind: source });
  tree.installRoot(original);
  const replace = (bind: unknown) => tree.installRoot(new Instance(tree, "text", { bind }));
  expect(() => replace({ get: () => "no subscribe" })).toThrow("Expected a Text binding");
  expect(() => replace(signal({ color: 0x112233 }))).toThrow("A Text binding must provide a string or number");
  expect(tree.root.children[0]).toBe(original);
  expect(packets).toBe(1);
  batchBindings(() => source.set("still connected"));
  expect(original.sent.text).toBe("still connected");
  expect(packets).toBe(2);
});

test("a subscription failure is reported after mount and a new source can take over", () => {
  const reports: unknown[] = [];
  const tree = new HostTree(() => {}, error => reports.push(error));
  const offline = Error("offline");
  const bind = binding(() => "cached", () => { throw offline; });
  const node = new Instance(tree, "text", { bind });
  tree.installRoot(node);
  expect(reports).toEqual([offline]);
  expect(node.sent.text).toBe("cached");
  const live = signal("connected");
  node.update({ bind: live });
  tree.flush();
  batchBindings(() => live.set("updated"));
  expect(node.sent.text).toBe("updated");
  expect(reports).toHaveLength(1);
});

test("a failed read after subscribing preserves the committed label until the next notification", () => {
  const reports: unknown[] = [];
  const tree = new HostTree(() => {}, error => reports.push(error));
  const failure = Error("read failed");
  let reading: string | undefined = "initial", notify: () => void;
  const bind = binding(() => {
    if (reading === undefined) throw failure;
    return reading;
  }, changed => {
    notify = changed;
    reading = undefined;
    return () => {};
  });
  const node = new Instance(tree, "text", { bind });
  tree.installRoot(node);
  expect(reports).toEqual([failure]);
  expect(node.sent.text).toBe("initial");
  reading = "recovered";
  batchBindings(() => notify());
  expect(node.sent.text).toBe("recovered");
  expect(reports).toHaveLength(1);
});

test("a synchronous nested batch patches each bound instance once, including across roots", async () => {
  const source = signal(1);
  const app = mountReact(<VStack><Text bind={source}/><Text bind={source} color={0xababab}/></VStack>);
  const solid = mountSolid(() => SolidText({ bind: source }));
  try {
    const result = batchBindings(() => {
      source.set(2);
      batchBindings(() => { source.set(3); });
      expect(app.commits).toHaveLength(1);
      expect(solid.commits).toHaveLength(1);
      source.set(4);
      return source.get();
    });
    expect(result).toBe(4);
    expect(app.commits[1]).toMatchObject({ commands: 2, properties: 2 });
    expect(app.labels()).toEqual(["4", "4"]);
    expect(solid.commits[1]).toMatchObject({ commands: 1, properties: 1 });
    expect(solid.labels()).toEqual(["4"]);
    expect(solid.tree.root.children[0].sent.text).toBe("4");
    expect(() => batchBindings(() => { source.set(5); throw Error("stop"); })).toThrow("stop");
    expect(app.labels()).toEqual(["5", "5"]);
    await Promise.resolve();
    expect(app.commits).toHaveLength(3);
    expect(solid.commits).toHaveLength(3);
    expect(solid.labels()).toEqual(["5"]);
  } finally { app.unmount(); solid.unmount(); }
});
