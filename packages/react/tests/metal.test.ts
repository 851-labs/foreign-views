import { expect, test } from "bun:test";
import { createElement } from "react";
import { MetalView } from "@foreign-views/metal/react";
import { mount } from "@foreign-views/react/testing";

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
