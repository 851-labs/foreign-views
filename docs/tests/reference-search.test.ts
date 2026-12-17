import { beforeAll, test, expect } from "bun:test";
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

test("show a component once while keeping every package-specific lookup", () => {
  const web = ranked(index, "WebView").filter(s => s.title === "WebView");
  expect(web.map(s => s.id)).toEqual(["api-components-web-view"]);
  for (const pkg of ["react", "solid", "swiftui"]) {
    expect(ranked(index, `@foreign-views/${pkg}.WebView`)[0]?.id).toBe(`api-packages-${pkg}--WebView`);
  }
  expect(ranked(index, "ComponentProps.WebView")[0]?.id).toBe("api-packages-core--ComponentProps--WebView");
});

test("a qualified property opens the definition and a task opens the guide", () => {
  const first = (q: string) => ranked(index, q)[0]?.id;
  const lookups = {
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
    "@foreign-views/solid.ListProps.children": "api-packages-solid--ListProps--children",
    "@foreign-views/react#ListProps.children": "api-packages-react--ListProps--children",
    "bun run start": "api-cli-checkout--start",
    "bun run build": "api-cli-checkout--build",
    "bun run check coverage": "api-cli-checks--check-coverage",
    "bun run bench pulse": "api-cli-benchmarks--bench-pulse",
    "bun run docs test": "api-cli-docs--docs-test",
    "module.json.views.initializer.arguments.binding": "api-config-module--views-initializer-arguments-binding",
  };
  for (const [query, id] of Object.entries(lookups)) expect(first(query), query).toBe(id);
  expect(first("@foreign-views/nonexistent.runApp")).toBeUndefined();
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
