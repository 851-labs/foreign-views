import { expect, test } from "bun:test";
import { HostTree, Instance } from "../src/tree";

test("a native orbit requires two supplied angles in the frame parameter block", () => {
  const tree = new HostTree(() => {}, e => { throw e; });
  const orbit = (orbitOffset: number, count: number) =>
    new Instance(tree, "metal", { shader: "test", orbitOffset, uniforms: new Float32Array(count) });
  expect(orbit(0, 2).props.orbitOffset).toBe(0);
  expect(orbit(14, 16).props.orbitOffset).toBe(14);
  for (const [offset, count] of [[-1, 4], [0.5, 3], [5, 6], [14, 15], [15, 20]]) {
    expect(() => orbit(offset, count)).toThrow(RangeError);
  }
});
