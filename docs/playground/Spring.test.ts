import { expect, test } from "bun:test";
import { createElement } from "react";
import { mount } from "@foreign-views/react/testing";
import App, { windowOptions } from "./Spring";
import { SpringStage } from "./foreign-views.generated";

test("Replay updates the spring in place and keeps the same native node", () => {
  const app = mount(createElement(App));
  try {
    const [spring] = app.nodes("native");
    expect(windowOptions.requires).toContain(SpringStage);
    expect(spring.props.nativeType).toBe(SpringStage.name);
    expect(app.control("Replay").props.shortcut).toBe("space");
    for (const replay of [0, 1, 2]) {
      if (replay) app.send("Replay", "press");
      expect(app.nodes("native")[0]).toBe(spring);
      expect(JSON.parse(String(spring.props.nativeConfig))).toEqual({ $contract: SpringStage.contract, replay });
    }
    expect(app.errors).toEqual([]);
  } finally {
    app.unmount();
  }
});
