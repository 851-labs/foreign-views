import { expect, test } from "bun:test";
import { HostTree, Instance } from "../src/tree";

test("invalid mesh and slider ranges fail before crossing FFI", () => {
  const tree = new HostTree(() => {}, error => { throw error; });
  expect(() => new Instance(tree, "mesh", { columns: 2, points: [], colors: [] }))
    .toThrow("Invalid mesh dimensions");
  expect(() => new Instance(tree, "slider", { label: "Test", value: 2 }))
    .toThrow("Slider outside its range");
});
