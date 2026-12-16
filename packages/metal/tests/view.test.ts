import { expect, test } from "bun:test";
import { batch } from "@foreign-views/core";
import { mount } from "@foreign-views/appkit/testing";
import { MetalView } from "@foreign-views/metal";
import { changes } from "../../core/src/inspect/changes";

test("Metal actions keep their handle, don't recompile a shader or resend a buffer", () => {
  const view = new MetalView({ shader: "dummy", particles: new Float32Array(1024), uniforms: [0,0], orbitOffset: 0 });
  const app = mount(view);
  try {
    const id = view.handle;
    batch(() => view.pause().center().reset().savePNG());
    expect(changes(app.packets[1])).toEqual([{ id: id!, op: "patch", keys: ["paused","interactionReset","reset","capture"] }]);
    batch(() => view.play().reset().center());
    expect(view.handle).toBe(id);
    expect(view.props.reset).toBe(2);
    expect(app.commits[2].bytes).toBeLessThan(64);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
