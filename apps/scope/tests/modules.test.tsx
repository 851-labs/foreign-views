import { expect, test } from "bun:test";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { Text as SolidText } from "@foreign-views/swiftui/solid";
import { GridInk, PlaybackRate } from "../src/foreign-views.generated";
import { mount } from "@foreign-views/appkit/testing";
import App from "../src/App";

test("generated SwiftUI wrappers place named content and callbacks in both JSX renderers", () => {
  const Rate = reactView(PlaybackRate), SolidRate = solidView(PlaybackRate);
  const speeds: number[] = [];
  const onRate = (value: number) => { speeds.push(value); };
  const a = react(<Rate speed={1} onRate={onRate} slots={{ heading: <Text>Speed</Text>, label: <Text>1×</Text> }} />);
  const b = solid(() => SolidRate({ speed: 1, onRate, get slots() {
    return { heading: SolidText({ children: "Speed" }), label: SolidText({ children: "1×" }) };
  } }));
  try {
    for (const host of [a,b]) {
      const node = host.nodes("native").find(n => n.props.nativeType === PlaybackRate.name)!;
      expect(node.children.map(n => n.children[0].props.text)).toEqual(["1×", "Speed"]);
      host.send(node, "native", '{"name":"onRate","value":1.5}', 1);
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
    app.send(node(PlaybackRate.name), "native", '{"name":"onRate","value":0.5}', 1);
    expect(surface.props.speed).toBe(.5);
    expect(app.labels()).toContain("0.5×");
    app.send(node(GridInk.name), "native", '{"name":"onColor","value":16711680}');
    expect((surface.props.uniforms as number[]).slice(-3)).toEqual([1,0,0]);
    expect(app.nodes("metal")[0]).toBe(surface);
    expect(app.packets.slice(1).every(p => p.length < 512)).toBe(true);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
