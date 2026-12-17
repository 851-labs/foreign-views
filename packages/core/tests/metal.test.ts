import { expect, test } from "bun:test";
import { HostTree, Instance } from "../src/tree";

test("malformed texture or particle buffers leave the mounted Metal data intact", () => {
  const tree = new HostTree(() => {}, e => { throw e; });
  const pixels = new Uint8Array([1, 2, 3, 4]);
  const texture = { width: 2, height: 2, pixels };
  const input = { shader: "test", texture, particles: new Float32Array(4) };
  const node = new Instance(tree, "metal", input);
  tree.installRoot(node);
  for (const invalid of [{ width: 3 }, { width: 1.5 }, { pixels: new Float32Array(4) }]) {
    expect(() => node.update({ ...input, texture: { ...texture, ...invalid } })).toThrow("one byte per texel");
  }
  expect(() => node.update({ ...input, particles: new Float32Array(7) })).toThrow("four floats per particle");
  expect(tree.changed.size).toBe(0);
  expect(node.props.pixels).toBe(pixels);
  expect(node.props.particles).toBe(input.particles);
});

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
