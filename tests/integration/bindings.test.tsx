import { expect, test } from "bun:test";
import { batchBindings, signal } from "@foreign-views/core";
import { Text, VStack } from "@foreign-views/react";
import { Text as SolidText, createRoot as solidRoot } from "@foreign-views/solid";
import { mount } from "../helpers/harness";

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
