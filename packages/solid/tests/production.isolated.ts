import { expect, test } from "bun:test";
import { DEV } from "@foreign-views/solid/client";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount } from "@foreign-views/solid/testing";

test("production TSX shares the renderer's client graph and omits refresh hooks", async () => {
  expect(DEV).toBeUndefined();
  const { app } = await compileSolid<typeof import("./fixtures/Renderer")>(
    import.meta.dir + "/fixtures/Renderer.tsx", { hot() { throw Error("Unexpected refresh registration"); } },
  );
  const scene = app.scene();
  const ui = mount(scene.App);
  try {
    ui.send("Add 0", "press");
    expect(scene.title()?.sent.text).toBe("Count 1");
    scene.setStyle("visible", false);
    expect(ui.nodes("button")).toHaveLength(0);
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
  expect(scene.log).toContain("disposed");
});
