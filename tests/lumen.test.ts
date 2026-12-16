import { expect, test } from "bun:test";
import { createElement } from "react";
import { HostTree, Instance } from "@foreign-views/core";
import { MetalView } from "@foreign-views/react";
import Lumen from "../apps/lumen/App";
import { mount } from "./harness";

test("Lumen drags need no React commit and Center preserves the paused scene", () => {
  const app = mount(createElement(Lumen));
  try {
    const canvas = app.nodes("metal")[0];
    expect(canvas.props.shader).toContain("f.pointer");
    expect(canvas.props.wantsDrag).toBeUndefined();
    expect(canvas.props.wantsDragEnd).toBeUndefined();
    expect(app.control("Pause").props.shortcut).toBe("space");
    app.send("Pause", "press");
    app.send("Glow", "slider", 0.25);
    app.send(app.nodes("web")[0], "message", "2,0.875");
    const { uniforms, reset, interactionReset } = canvas.props;
    const commits = app.commits.length;
    app.send(canvas, "dragStart", 0.5, 0.5);
    for (let i = 1; i <= 120; i++) app.send(canvas, "drag", i / 120, 0.7);
    app.send(canvas, "dragEnd", 1, 0.7);
    expect(app.commits).toHaveLength(commits);
    expect(app.control("Center artwork").props.shortcut).toBe("cmd+0");
    app.send("Center artwork", "press");
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    expect(canvas.props.interactionReset).toBe(Number(interactionReset) + 1);
    expect(canvas.props.paused).toBeTrue();
    expect(canvas.props.reset).toBe(reset);
    expect(canvas.props.uniforms).toBe(uniforms);
    expect((uniforms as Float32Array)[3]).toBe(0.25);
    expect((uniforms as Float32Array)[9]).toBe(0.875);
    app.send("Next composition", "press");
    expect(canvas.props.reset).toBe(Number(reset) + 1);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Metal drag subscriptions can change independently on one mounted surface", () => {
  const moves: unknown[] = [], ends: unknown[] = [];
  const onDrag = (p: unknown) => { moves.push(p); };
  const onDragEnd = (p: unknown) => { ends.push(p); };
  const shader = "test";
  const app = mount(createElement(MetalView, { shader, onDragEnd }));
  try {
    const canvas = app.nodes("metal")[0];
    expect(canvas.props.wantsDrag).toBeUndefined();
    expect(canvas.props.wantsDragEnd).toBeTrue();
    app.send(canvas, "dragEnd", 0.25, 0.75);
    expect(ends).toEqual([{ x: 0.25, y: 0.75 }]);
    app.render(createElement(MetalView, { shader, onDrag, onDragEnd }));
    expect(canvas.props.wantsDrag).toBeTrue();
    app.send(canvas, "dragStart", 0.5, 0.25);
    app.send(canvas, "drag", 0.75, 0.125);
    app.send(canvas, "dragEnd", 0.75, 0.125);
    expect(moves).toEqual([
      { x: 0.5, y: 0.25, dx: 0, dy: 0 },
      { x: 0.75, y: 0.125, dx: 0.25, dy: -0.125 },
    ]);
    expect(ends.at(-1)).toEqual({ x: 0.75, y: 0.125 });
    app.render(createElement(MetalView, { shader, onDrag }));
    expect(canvas.props.wantsDragEnd).toBeUndefined();
    app.render(createElement(MetalView, { shader }));
    expect(canvas.props.wantsDrag).toBeUndefined();
    expect(app.nodes("metal")[0]).toBe(canvas);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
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
