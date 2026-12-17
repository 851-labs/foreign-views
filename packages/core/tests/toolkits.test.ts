import { expect, test } from "bun:test";
import { createElement } from "react";
import type { Style } from "@foreign-views/core";
import { componentNames, toolkitFor } from "@foreign-views/core/describe";
import * as tags from "@foreign-views/core/tags";
import * as ReactRenderer from "@foreign-views/react";
import { mount as mountReact } from "@foreign-views/react/testing";
import * as SolidRenderer from "@foreign-views/solid";
import { mount as mountSolid } from "@foreign-views/solid/testing";
import * as AppKit from "@foreign-views/appkit";
import * as AppKitReact from "@foreign-views/appkit/react";
import * as AppKitSolid from "@foreign-views/appkit/solid";
import * as Metal from "@foreign-views/metal";
import * as MetalReact from "@foreign-views/metal/react";
import * as MetalSolid from "@foreign-views/metal/solid";
import * as SwiftUI from "@foreign-views/swiftui";
import * as SwiftUIReact from "@foreign-views/swiftui/react";
import * as SwiftUISolid from "@foreign-views/swiftui/solid";

test("renderer entry points expose host factories without built-in views", () => {
  for (const renderer of [ReactRenderer, SolidRenderer]) {
    expect(renderer.hostComponent).toBeFunction();
    expect(renderer.nativeComponent).toBeFunction();
    expect(renderer.runApp).toBeFunction();
    for (const name of [...componentNames, "List"]) expect(Object.hasOwn(renderer, name)).toBeFalse();
  }
});

test("each toolkit owns the same host tags in TypeScript, React and Solid", () => {
  const toolkits = {
    appkit: [AppKit, AppKitReact, AppKitSolid],
    metal: [Metal, MetalReact, MetalSolid],
    swiftui: [SwiftUI, SwiftUIReact, SwiftUISolid],
  } as const;
  for (const [name, [plain, react, solid]] of Object.entries(toolkits)) {
    const hosts = componentNames.filter(tag => toolkitFor(tag) === name);
    expect(Object.keys(plain).filter(key => Object.hasOwn(tags, key)).sort()).toEqual(hosts.sort());
    const jsx = name === "swiftui" ? [...hosts, "List"].sort() : hosts;
    expect(Object.keys(react).sort()).toEqual(jsx);
    expect(Object.keys(solid).sort()).toEqual(jsx);
  }
  const react = { ...AppKitReact, ...MetalReact, ...SwiftUIReact };
  for (const name of componentNames) expect<unknown>(react[name]).toBe(tags[name]);
});

test("SwiftUI List children receive values in React and accessors in Solid", () => {
  const style: Style = { fill: true };
  const rows = { ...style, data: ["One", "Two"], rowHeight: 24, keyOf: (name: string) => name };
  const react: SwiftUIReact.ListProps<string> = {
    ...rows, children: (item, index) => createElement(SwiftUIReact.Text, { children: index + " " + item }),
  };
  const solid: SwiftUISolid.ListProps<string> = {
    ...rows, children: (item, index) => SwiftUISolid.Text({ children: index() + " " + item() }),
  };
  const a = mountReact(createElement(SwiftUIReact.List<string>, react));
  const b = mountSolid(() => SwiftUISolid.List(solid));
  try {
    for (const app of [a, b]) {
      expect(app.labels()).toEqual(["0 One", "1 Two"]);
      expect(app.errors).toEqual([]);
    }
  } finally { a.unmount(); b.unmount(); }
});

// Type-only exports are invisible to the namespace checks above.
// @ts-expect-error ListProps belongs to SwiftUI.
type ReactList = ReactRenderer.ListProps<string>;
// @ts-expect-error ListProps belongs to SwiftUI.
type SolidList = SolidRenderer.ListProps<string>;
// @ts-expect-error ListProps belongs to SwiftUI.
type AppKitReactList = AppKitReact.ListProps<string>;
// @ts-expect-error ListProps belongs to SwiftUI.
type AppKitSolidList = AppKitSolid.ListProps<string>;
// @ts-expect-error ListProps belongs to SwiftUI.
type MetalReactList = MetalReact.ListProps<string>;
// @ts-expect-error ListProps belongs to SwiftUI.
type MetalSolidList = MetalSolid.ListProps<string>;

// Both renderers must preserve the toolkit's prop types when binding a tag.
if (false) {
  const web: SwiftUI.WebProps = { html: "<p>Hello</p>" };
  const metal: Metal.MetalProps = { shader: "source" };
  const wave: SwiftUI.Wave = { base: 1, amplitude: 0.25, frequency: 2 };
  const points: [SwiftUI.Wave, SwiftUI.Wave][] = [[0, 0], [1, 0], [0, 1], [wave, 1]];
  const mesh = { columns: 2, points, colors: [0, 1, 2, 3] };
  createElement(SwiftUIReact.WebView, web);
  createElement(SwiftUIReact.MeshGradient, mesh);
  createElement(MetalReact.MetalView, metal);
  SwiftUISolid.WebView(web);
  SwiftUISolid.MeshGradient(mesh);
  MetalSolid.MetalView(metal);
  // @ts-expect-error MetalView requires a shader.
  createElement(MetalReact.MetalView, web);
  // @ts-expect-error WebView requires HTML.
  SwiftUISolid.WebView(metal);
}
