import { expect, test } from "bun:test";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { nativeComponent as reactView, Text } from "@foreign-views/react";
import { nativeComponent as solidView, Text as SolidText } from "@foreign-views/solid";
import { GridInk, PlaybackRate } from "../foreign-views.generated";
import { mount } from "@foreign-views/appkit/testing";
import App from "../App";

test("generated SwiftUI wrappers accept native children and callbacks in both JSX renderers", () => {
  const Rate = reactView(PlaybackRate), SolidRate = solidView(PlaybackRate);
  const speeds: number[] = [];
  const onRate = (value: number) => { speeds.push(value); };
  const a = react(<Rate speed={1} onRate={onRate}><Text>1×</Text></Rate>);
  const b = solid(() => SolidRate({ speed: 1, onRate, get children() { return SolidText({ children: "1×" }); } }));
  try {
    for (const host of [a,b]) {
      const node = host.nodes("native")[0];
      expect(node.children[0].props.text).toBe("1×");
      host.send(node, "native", '{"name":"onRate","value":1.5}');
      expect(host.errors).toEqual([]);
    }
    expect(speeds).toEqual([1.5,1.5]);
  } finally { a.unmount(); b.unmount(); }
});

test("generated events update the clock and grid without replacing the surface", () => {
  const app = mount(App());
  try {
    const node = (name: string) => app.nodes("native").find(n => n.props.nativeType === name)!;
    const surface = app.nodes("metal")[0];
    app.send(node(PlaybackRate.name), "native", '{"name":"onRate","value":0.5}');
    expect(surface.props.speed).toBe(.5);
    expect(app.labels()).toContain("0.5×");
    app.send(node(GridInk.name), "native", '{"name":"onColor","value":16711680}');
    expect((surface.props.uniforms as number[]).slice(-3)).toEqual([1,0,0]);
    expect(app.nodes("metal")[0]).toBe(surface);
    expect(app.packets.slice(1).every(p => p.length < 512)).toBe(true);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
