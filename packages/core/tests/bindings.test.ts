import { expect, test } from "bun:test";
import { signal } from "../bindings";
import { HostTree, Instance } from "../tree";

test("a Text binding cannot share a label with children", () => {
  const source = signal("valid");
  const errors: unknown[] = [];
  const tree = new HostTree(() => {}, e => errors.push(e));
  tree.root.add(new Instance(tree, "text", { children: "bad", bind: source }));
  tree.flush();
  expect(String(errors[0])).toContain("both children");
  expect(tree.mounted.size).toBe(1);
});
