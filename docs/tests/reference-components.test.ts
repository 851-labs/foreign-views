import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";
import { components, style } from "../../packages/core/src/component-data.generated";
import { componentNames, describeComponent, type Property } from "../../packages/core/src/describe";
import { checkFieldNames, componentPages, sharedStyles } from "../scripts/reference/components";
import { fields } from "../scripts/reference/component-fields";
import { memberId, pageId, type ApiPage } from "../src/reference/model";

const root = resolve(import.meta.dir, "../..");
const source = readFileSync(resolve(root, "packages/core/src/components.ts"), "utf8").split("\n");
const pages = await componentPages();
const page = (title: string) => pages.find(item => item.title === title)!;
const entries = (item: ApiPage) => item.sections.flatMap(section => section.entries);

test("the component reference covers each catalog field once, with shared Style and local overrides", async () => {
  expect(pages).toEqual(await componentPages());
  expect(pages.map(item => item.title).sort()).toEqual([...componentNames, "Style"].sort());
  expect(new Set(pages.map(item => item.path)).size).toBe(pages.length);
  expect(Object.keys(components).sort()).toEqual([...componentNames].sort());
  expect(componentNames.length).toBe(28);
  expect(entries(page("Style"))).toHaveLength(40);
  const own = componentNames.flatMap(name => entries(page(name)));
  expect(own).toHaveLength(153);
  expect(own.filter(row => row.key.startsWith("on"))).toHaveLength(17);

  for (const name of [...componentNames, "Style"] as const) {
    const current = page(name);
    expect(current.group).toBe("Components");
    const catalog: Record<string, Property> = name === "Style" ? style : components[name];
    const rows = entries(current);
    expect(rows.map(item => item.key).sort()).toEqual(Object.keys(catalog).sort());
    expect(current.examples?.map(example => example.title)).toEqual(["React", "Solid"]);
    if (name !== "Style") {
      expect(current.links?.filter(link => "id" in link && link.id === "api-components-style")).toHaveLength(1);
      expect(current.examples?.every(example => example.code.includes("<" + name))).toBe(true);
    }
    for (const [key, field] of Object.entries(catalog)) {
      const row = rows.find(item => item.key === key)!;
      expect(row.name).toBe(key);
      expect(row.signature).toBe(key + (field.required ? "" : "?") + ": " + field.type);
      expect(row.summary.length).toBeGreaterThan(20);
      expect(row.terms).toContain(name + "." + key);
      expect(row.source).toMatch(/^packages\/core\/src\/components\.ts#L\d+$/);
      expect(source[Number(row.source!.split("#L")[1]) - 1]).toMatch(new RegExp("\\b" + key + "\\??:"));
    }
  }
  for (const name of ["Button", "Action"]) {
    const override = entries(page(name)).find(item => item.key === "bindProps");
    expect(override?.role).toBe("Override");
    expect(override?.signature).toContain("ControlBindings");
  }
});

test("component imports and package links identify each toolkit in both renderers", () => {
  for (const name of componentNames) {
    const current = page(name);
    const toolkit = Object.hasOwn(sharedStyles, name) ? "AppKit" : name === "MetalView" ? "Metal" : "SwiftUI";
    expect(current.provider?.name, name).toBe(toolkit);
    const packages = ["react", "solid"].map(renderer => toolkit.toLowerCase() + "/" + renderer);
    expect(current.imports).toEqual(packages.map(path => `import { ${name} } from "@foreign-views/${path}";`));
    expect(current.provider?.exports).toEqual(packages.map(path => ({
      title: "@foreign-views/" + path, id: memberId(pageId("api/packages/" + path), name),
    })));
  }
  expect(page("Style").imports).toEqual(['import type { Style } from "@foreign-views/core";']);
  expect(page("Style").provider?.name).toBe("Core");
  expect(page("Style").provider?.exports).toEqual([{ title: "@foreign-views/core", id: "api-packages-core--Style" }]);
  for (const example of page("Toolbar").examples!) {
    const renderer = example.title!.toLowerCase();
    expect(example.code).toContain(`import { SplitPane, SplitView, Toolbar, ToolbarGroup } from "@foreign-views/appkit/${renderer}";`);
    expect(example.code).toContain(`import { Button, Spacer, Text, TextField } from "@foreign-views/swiftui/${renderer}";`);
  }
});

test("native links point to Swift implementations separately from the typed props", () => {
  for (const item of pages) {
    const native = item.provider?.source;
    if (!native) throw Error("Missing native source for " + item.title);
    expect(item.source).toMatch(/^packages\/core\/src\/components\.ts#L\d+$/);
    expect(native).toMatch(/^packages\/native\/src\/ForeignViewsNative\/\w+\.swift#L\d+$/);
    const [path, line] = native.split("#L");
    const implementation = readFileSync(resolve(root, path), "utf8").split("\n")[Number(line) - 1];
    expect(implementation.trim().length).toBeGreaterThan(0);
    if (item.title === "VStack") expect(implementation).toContain("VStack(alignment: horizontal");
    if (item.title === "WebView") expect(implementation).toContain("struct LocalWebView: NSViewRepresentable");
  }
});

test("qualified links use the exact field spelling and resolve to documented members", () => {
  for (const [name, slug] of Object.entries({
    VStack: "v-stack", HStack: "h-stack", ZStack: "z-stack", TextField: "text-field",
    FixedRows: "fixed-rows", WebView: "web-view", MetalView: "metal-view", SidebarItem: "sidebar-item",
  })) expect(page(name).path).toBe("api/components/" + slug);
  const item = page("SidebarItem");
  const callback = entries(item).find(field => field.key === "onExpandedChange")!;
  expect(memberId(pageId(item.path), callback.key)).toBe("api-components-sidebar-item--onExpandedChange");
  expect(callback.role).toBe("Optional callback");
  expect(item.links).toContainEqual({ id: "keep-folders-open", title: "Keep a folder open during search" });
  const known = new Set(pages.map(item => pageId(item.path)));
  for (const current of pages) {
    for (const link of current.links ?? []) {
      if ("id" in link && link.id.startsWith("api-components-")) expect(known.has(link.id)).toBe(true);
      if ("source" in link) expect(readFileSync(resolve(root, link.source.split("#")[0])).length).toBeGreaterThan(0);
    }
  }
});

test("component lookups connect to the task and its runnable example", () => {
  const paths = {
    SidebarItem: ["mail-target", "mail"],
    Menu: ["mail-guide", "mail"],
    Toolbar: ["windows", "mail"],
    Button: ["controls", "waveform"],
    WebView: ["webview", "lumen"],
    MetalView: ["metalview", "scope", "lumen"],
    ScrollView: ["lists", "siri"],
    FixedRows: ["lists", "relay", "api-packages-swiftui-react--List", "api-packages-swiftui-solid--List"],
  };
  for (const [name, expected] of Object.entries(paths)) {
    const item = page(name);
    expect(item.context?.slice(0, 2), name).toEqual(["React", "Solid"]);
    const links = item.links!.flatMap(link => "id" in link ? [link.id] : []);
    for (const id of expected) expect(links, name).toContain(id);
    expect(new Set(links).size, name).toBe(links.length);
  }
});

test("window declarations document only the Style fields their controllers consume", () => {
  const windowPages = pages.filter(page => page.context?.includes("Standalone window"));
  expect(windowPages.map(page => page.title).sort()).toEqual(Object.keys(sharedStyles).sort());
  expect(windowPages).toHaveLength(8);
  for (const current of windowPages) {
    for (const key of sharedStyles[current.title]) expect(Object.hasOwn(style, key)).toBe(true);
  }
  expect(sharedStyles.SidebarItem).toContain("accessible");
  expect(sharedStyles.SidebarItem).not.toContain("background");
  expect(sharedStyles.SidebarFooter).toEqual(["height", "hidden"]);
});

test("a stale field or misspelled callback breaks generation", () => {
  const { onExpandedChange, ...missing } = fields.SidebarItem;
  expect(() => checkFieldNames("SidebarItem", missing)).toThrow("SidebarItem.onExpandedChange");
  expect(() => checkFieldNames("SidebarItem", { ...missing, onExpandChange: onExpandedChange }))
    .toThrow("SidebarItem.onExpandChange");
  expect(() => checkFieldNames("Spacer", { alignment: "Stale" })).toThrow("Spacer.alignment");
});

// Compile the literal snippets without executing a renderer or opening windows.
// Use the SDK's Bun-only tsconfig. DOM's Node type would mask Solid child errors.
test("catalog expressions and complete reference examples typecheck in React and Solid", () => {
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
  if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
  const { options, errors } = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, root);
  expect(errors).toEqual([]);
  const virtual = new Map<string, string>();
  const fixture = (name: string, code: string) => virtual.set(resolve(root, "reference-" + name + ".tsx"), code);
  for (const [index, renderer] of ["react", "solid"].entries()) {
    const prefix = renderer === "solid" ? "/** @jsxImportSource @foreign-views/solid */\n" : "";
    const imports = componentNames.map(name => page(name).imports![index]).join("\n");
    const expressions = componentNames.map(name => describeComponent(name).example);
    // The negative fixture also proves the virtual program really loaded each renderer’s props.
    fixture(renderer, [prefix + imports, page("Style").imports![0], "const style: Style = { top: 2 };",
      ...expressions.map(code => "(" + code + ");"),
      "// @ts-expect-error The callback must be spelled onExpandedChange.",
      '<SidebarItem label="Books" onPress={() => {}} onExpandChange={() => {}}/>;',
    ].join("\n"));
    for (const item of pages) {
      const example = item.examples!.find(value => value.title?.toLowerCase() === renderer)!;
      fixture(renderer + "-" + item.title, example.code +
        '\nconst checkOptions: import("@foreign-views/' + renderer + '").WindowOptions = windowOptions;\n<App/>;');
    }
  }

  const host = ts.createCompilerHost(options);
  const read = host.readFile, exists = host.fileExists;
  host.readFile = name => virtual.get(name) ?? read(name);
  host.fileExists = name => virtual.has(name) || exists(name);
  const files = config.config.files.map((path: string) => resolve(root, path));
  const program = ts.createProgram([...files, ...virtual.keys()], options, host);
  for (const name of virtual.keys()) expect(program.getSourceFile(name)?.text).toBe(virtual.get(name)!);
  const failures = ts.getPreEmitDiagnostics(program);
  expect(ts.formatDiagnostics(failures, host)).toBe("");
}, 30_000);

const load = createRequire(resolve(root, "App.tsx"));

// Only evaluate the local, authored examples. Compile in memory to keep the
// tests independent of the desktop, the filesystem watcher and the Mac SDK.
function exampleApp(source: string, solid: boolean) {
  if (solid) {
    // Use the same universal transform and client instance as the Solid host.
    source = load("@babel/core").transformSync(source, {
      filename: "App.tsx", babelrc: false, configFile: false,
      plugins: [[load.resolve("@babel/plugin-transform-typescript"), { isTSX: true, onlyRemoveTypeImports: true }]],
      presets: [[load.resolve("babel-preset-solid"), {
        generate: "universal", moduleName: "@foreign-views/solid", contextToCustomElements: false,
      }]],
    }).code;
  }
  const js = ts.transpileModule(source, {
    fileName: "App.tsx",
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {} as { default: () => unknown };
  new Function("exports", "require", js.outputText)(exports, (id: string) =>
    load(id === "solid-js" ? "@foreign-views/solid/client" : id));
  return exports.default;
}

type Harness = {
  labels(): string[];
  control(label: string): { sent: Record<string, unknown> };
  nodes(kind: string): object[];
  send(target: string | object, type: string, value?: string | number | boolean, second?: number): void;
  tree: { root: object };
  errors: unknown[];
  unmount(): void;
};

test("React and Solid examples mount the same native tree and respond to the same input", () => {
  const { snapshot } = load("@foreign-views/core/testing");
  const { createElement } = load("react");
  const { createComponent } = load("@foreign-views/solid");
  const react = load("@foreign-views/react/testing");
  const solid = load("@foreign-views/solid/testing");
  for (const item of pages) {
    const [reactExample, solidExample] = item.examples!;
    const left: Harness = react.mount(createElement(exampleApp(reactExample.code, false)));
    let right: Harness | undefined;
    try {
      const component = exampleApp(solidExample.code, true);
      right = solid.mount(() => createComponent(component, {})) as Harness;
      expect(snapshot(left.tree.root), item.title).toEqual(snapshot(right.tree.root));
      for (const app of [left, right]) {
        switch (item.title) {
          case "SidebarItem":
            app.send("Fiction", "press");
            expect(app.labels()).toEqual(["Fiction"]);
            app.send("Books", "toggle", false);
            expect(app.control("Books").sent.expanded).toBe(false);
            app.send("Open Books", "press");
            expect(app.labels()).toEqual(["Books"]);
            break;
          case "Toolbar":
            app.send("Audio", "press");
            expect(app.labels()).toEqual(["Audio"]);
            app.send("Search", "text", "Dune");
            expect(app.labels()).toEqual(["Dune"]);
            break;
          case "FixedRows":
            app.send(app.nodes("list")[0], "range", 80, 64);
            expect(app.labels()[0]).toBe("81");
            expect(app.labels()).toHaveLength(64);
            break;
          case "Slider":
            app.send("Volume", "slider", 0.7);
            expect(app.labels()).toEqual(["70%"]);
            break;
          case "Button":
            app.send("Add one", "press");
            expect(app.labels()).toEqual(["1"]);
            break;
          case "TextField":
            app.send("Name", "text", "Ada");
            expect(app.control("Name").sent.text).toBe("Ada");
            break;
          case "Action":
            app.send("Pin book", "press");
            expect(app.control("Pin book").sent.selected).toBe(true);
            break;
          case "Toggle":
            app.send("Show previews", "toggle", false);
            expect(app.control("Show previews").sent.checked).toBe(false);
            break;
          case "Menu":
            app.send("Finished", "press");
            expect(app.control("Finished").sent.selected).toBe(true);
            break;
          case "WebView":
            app.send(app.nodes("web")[0], "message", "Ready");
            expect(app.labels()).toEqual(["Ready"]);
            break;
        }
        expect(app.errors, item.title).toEqual([]);
      }
      expect(snapshot(left.tree.root), item.title).toEqual(snapshot(right.tree.root));
    } finally {
      right?.unmount();
      left.unmount();
    }
  }
}, 30_000);
