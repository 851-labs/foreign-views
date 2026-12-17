import { beforeAll, test, expect } from "bun:test";
import { componentNames, toolkitFor } from "../../packages/core/src/describe";
import { content } from "../scripts/content";
import { reference } from "../scripts/reference";
import { pageId, memberId, type ApiEntry } from "../src/reference/model";
import { ranked, type Section } from "../src/search";

let api: Awaited<ReturnType<typeof reference>>;
let index: Section[];
beforeAll(async () => {
  const data = await content();
  api = await reference(new Set(Object.keys(data.anchors)));
  index = [...data.search, ...api.search];
  for (const ref of data.references) expect(api.ids, ref).toContain(ref);
}, 30_000);

test("take a task straight to the step, then its example or API", () => {
  const journeys: Record<string, string[]> = {
    "create app": ["new-project"],
    "release": ["shipping"],
    "sidebar right click": ["mail-target", "mail", "api-components-sidebar-item"],
    "WebView": ["api-components-web-view", "webview"],
    "NSWindow": ["api-packages-appkit--NSWindow"],
    "solid embed": ["embedded-jsx", "swatchbook"],
    "inspect": ["inspector"],
    "Inspector": ["inspect-demo"],
    "mail": ["mail"],
    "mail sidebar": ["mail-guide"],
    "right-click a row": ["mail-target", "mail"],
    "React setup": ["react"],
    "Solid setup": ["solid"],
    "headless tests": ["testing"],
    "check": ["checks"],
    "slow": ["performance"],
    "CLI": ["api-cli"],
    "reference": ["api"],
    "ship": ["shipping"],
    "--jsc": ["shipping-runtime"],
    "bun run create-app": ["api-cli-checkout--create-app"],
  };
  for (const [query, expected] of Object.entries(journeys)) {
    expect(ranked(index, query).slice(0, expected.length).map(s => s.id), query).toEqual(expected);
  }
});

test("show each build command in its directory and prefer the original package for unqualified imports", () => {
  const build = ranked(index, "bun run build").slice(0, 2);
  expect(build.map(s => [s.id, s.category])).toEqual([
    ["api-cli-checkout--build", "In the SDK checkout"],
    ["api-cli-project--build", "In your project"],
  ]);
  const options = ranked(index, "WindowOptions").filter(s => s.title === "WindowOptions");
  expect(options.map(s => s.id)).toEqual(["api-packages-core--WindowOptions"]);
  expect(ranked(index, "@foreign-views/react.WindowOptions")[0]?.id).toBe("api-packages-react--WindowOptions");
});

test("separate the JSX component and its task guide from the TypeScript constructor", () => {
  const web = ranked(index, "WebView").filter(s => s.title === "WebView");
  expect(web.map(s => s.id)).toEqual(["api-components-web-view", "api-packages-swiftui--WebView"]);
  expect(ranked(index, "SwiftUI React WebView")[0]?.id).toBe("api-packages-swiftui-react--WebView");
  expect(ranked(index, "SwiftUI WebView")[0]?.id).toBe("api-packages-swiftui--WebView");
  expect(ranked(index, "ComponentProps.WebView")[0]?.id).toBe("api-packages-core--ComponentProps--WebView");
});

test("each native tag has one component page and two toolkit-qualified JSX exports", () => {
  const components = api.pages.filter(page => page.group === "Components" && page.title !== "Style");
  expect(components).toHaveLength(componentNames.length);
  for (const name of componentNames) {
    const toolkit = toolkitFor(name);
    const page = components.find(p => p.title === name)!;
    expect(page.provider?.name.toLowerCase(), name).toBe(toolkit);
    expect(ranked(index, name)[0]?.id, name).toBe(pageId(page.path));
    for (const renderer of ["react", "solid"]) {
      const pkg = `@foreign-views/${toolkit}/${renderer}`;
      const id = `api-packages-${toolkit}-${renderer}--${name}`;
      expect(page.provider?.exports, name).toContainEqual({ title: pkg, id });
      expect(ranked(index, pkg + " " + name)[0]?.id, name).toBe(id);
      // A partial name may still suggest a different export such as MenuBar.
      const root = ranked(index, `@foreign-views/${renderer}.${name}`);
      expect(root.map(s => s.title), name).not.toContain(name);
    }
  }
});

test("a qualified property opens the definition and a task opens the guide", () => {
  const first = (q: string) => ranked(index, q)[0]?.id;
  const lookups = {
    "SwiftUI": "api-packages-swiftui",
    "SwiftUI Solid": "api-packages-swiftui-solid",
    "React Button": "api-components-button",
    "Toolbar Solid": "api-components-toolbar",
    "SidebarItem.onExpandedChange": "api-components-sidebar-item--onExpandedChange",
    "outline view": "keep-folders-open",
    "Keep folders open": "keep-folders-open",
    "@foreign-views/appkit": "api-packages-appkit",
    "AppKit": "appkit",
    "MeshGradient.color": "api-components-style--color",
    "MeshGradient.colors": "api-components-mesh-gradient--colors",
    "Button.bindProps": "api-components-button--bindProps",
    "NSButton.onPress": "api-appkit-ns-button--onPress",
    "NativeContext.emit": "api-swift-foreign-views-modules-native-context--emit",
    "react runApp": "api-packages-react--runApp",
    "@foreign-views/swiftui/solid ListProps": "api-packages-swiftui-solid--ListProps",
    "@foreign-views/swiftui/solid.ListProps.children": "api-packages-swiftui-solid--ListProps--children",
    "@foreign-views/swiftui/react#ListProps.children": "api-packages-swiftui-react--ListProps--children",
    "@foreign-views/swiftui/react VStack": "api-packages-swiftui-react--VStack",
    "@foreign-views/appkit/solid SidebarItem": "api-packages-appkit-solid--SidebarItem",
    "@foreign-views/metal/react MetalView": "api-packages-metal-react--MetalView",
    "@foreign-views/metal.MetalView": "api-packages-metal--MetalView",
    "@foreign-views/metal.MetalProps": "api-packages-metal--MetalProps",
    "@foreign-views/swiftui.WebProps": "api-packages-swiftui--WebProps",
    "@foreign-views/swiftui.Wave": "api-packages-swiftui--Wave",
    "@foreign-views/core.Style": "api-packages-core--Style",
    "@foreign-views/react.hostComponent": "api-packages-react--hostComponent",
    "@foreign-views/solid.nativeComponent": "api-packages-solid--nativeComponent",
    "bun run start": "api-cli-checkout--start",
    "bun run build": "api-cli-checkout--build",
    "bun run check coverage": "api-cli-checks--check-coverage",
    "bun run bench pulse": "api-cli-benchmarks--bench-pulse",
    "bun run docs test": "api-cli-docs--docs-test",
    "module.json.views.initializer.arguments.binding": "api-config-module--views-initializer-arguments-binding",
  };
  for (const [query, id] of Object.entries(lookups)) expect(first(query), query).toBe(id);
  expect(first("@foreign-views/nonexistent.runApp")).toBeUndefined();
  expect(first("@foreign-views/solid.ListProps.children")).toBeUndefined();
  expect(first("@foreign-views/react.List")).toBeUndefined();
});

test("the index covers each member and resolves shared styles without shadowing overrides", () => {
  const hits = new Set(index.map(item => item.id));
  expect(hits.size).toBe(index.length);
  for (const page of api.pages) {
    const id = pageId(page.path);
    expect(hits.has(id), id).toBe(true);
    function check(item: ApiEntry, parent: string, scope: string) {
      const key = memberId(parent, item.key);
      expect(hits.has(key), key).toBe(true);
      const qualified = scope + "." + item.name;
      if (page.group === "Packages") expect(ranked(index, qualified)[0]?.id, qualified).toBe(key);
      item.members?.forEach(m => check(m, key, qualified));
    }
    const own = page.sections.flatMap(s => s.entries);
    own.forEach(e => check(e, id, page.title));
    for (const shared of page.shared ?? []) {
      expect(own.some(e => e.name === shared.name), shared.name).toBe(false);
      expect(hits.has(shared.id)).toBe(true);
    }
  }
  const sidebar = api.pages.find(p => p.title === "SidebarItem")!;
  expect(sidebar.shared?.map(s => s.name)).toContain("disabled");
  expect(sidebar.shared?.map(s => s.name)).not.toContain("width");
  expect(api.coverage.byPackage.every(p => p.reviewed === p.imports && !p.missing.length)).toBe(true);
});
