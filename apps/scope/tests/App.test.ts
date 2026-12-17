import { expect, test } from "bun:test";
import { table, segments } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { changes } from "../../../packages/core/src/inspect/changes";
import App from "../src/App";
import { PlaybackRate } from "../src/foreign-views.generated";

test("AppKit, SwiftUI and Metal update together without remounting or resending assets", () => {
  const app = mount(App());
  try {
    const surface = app.nodes("metal")[0];
    const original = app.nodes().map(node => node.id);
    const views = { table, segments };
    const native = (name: keyof typeof views) => app.nodes("native").find(node => node.props.nativeType === views[name].name)!;
    const params = () => surface.props.uniforms as number[];
    app.send(native("table"), "native", JSON.stringify({ name: "onSelect", value: "Halo" }), 1);
    expect(params().slice(0,2)).toEqual([5,9]);
    expect(app.labels()).toContain("Halo");
    expect(app.labels()).toContain("5 : 9");
    app.send(native("segments"), "native", JSON.stringify({ name: "onChange", value: 2 }));
    app.send("Ribbon width", "slider", 0.83);
    app.send("Grid", "toggle", false);
    expect(params().slice(2,5)).toEqual([0.83,2,0]);
    expect(app.labels()).toContain("83%");
    app.send("Pause", "press");
    expect(surface.props.paused).toBe(true);
    const rate = app.nodes("native").find(n => n.props.nativeType === PlaybackRate.name)!;
    expect(rate.children.map(n => n.children[0].props.text)).toEqual(["1×", "Playback speed"]);
    app.send(rate, "native", JSON.stringify({ name: "onRate", value: 1.5 }), 1);
    expect(rate.children.map(n => n.children[0].props.text)).toEqual(["1.5×", "Playback speed"]);
    expect(surface.props.speed).toBe(1.5);
    const before = app.commits.length;
    for (let i=0; i<120; i++) app.send(surface,"drag",i/120,0.25);
    expect(app.commits).toHaveLength(before);
    app.send(surface, "dragEnd", .5, .5);
    expect(app.commits).toHaveLength(before + 1);
    app.send("Center", "press");
    app.send("Save PNG", "press");
    app.send("Play", "press");
    expect(surface.props).toMatchObject({ paused: false, interactionReset: 1, capture: 1 });
    expect(app.nodes().map(node => node.id)).toEqual(original);
    for (const packet of app.packets.slice(1)) {
      expect(packet.length).toBeLessThan(1024);
      for (const update of changes(packet)) {
        expect(update.op).toBe("patch");
        expect(update.keys.some(key => ["particles", "shader", "nativeData"].includes(key))).toBe(false);
      }
    }
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
