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
    function check(item: ApiEntry, parent: string) {
      const key = memberId(parent, item.key);
      expect(hits.has(key), key).toBe(true);
      item.members?.forEach(m => check(m, key));
    }
    const own = page.sections.flatMap(s => s.entries);
    own.forEach(e => check(e, id));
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
