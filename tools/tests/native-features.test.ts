import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { nativeSources } from "../../packages/core/src/native-paths";
import { kinds, kindsByName } from "@foreign-views/core";
import { componentNames, toolkitFor } from "@foreign-views/core/describe";
import { compileWindow } from "../cli/embed";
import { nativeOmissions, packageSource } from "../cli/modules";
import { features, optionalKinds } from "../cli/release/native-features";

async function bundle(source: string, minify = true) {
  const entry = resolve(import.meta.dir, "virtual-main.ts");
  const result = await Bun.build({
    entrypoints: [entry], files: { [entry]: source },
    minify, target: "bun", metafile: true,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  expect(result.success).toBe(true);
  return result.metafile!;
}

function kept(graph: Bun.BuildMetafile) {
  const removed = new Set(nativeOmissions(graph));
  return [...features.keys()].filter(f => !removed.has(f)).map(f => f.slice(8)).sort();
}

function use(path: string, name: string) {
  return `import { ${name} as Control } from "@foreign-views/${path}"; console.log(Control)`;
}

const renderers = ["react", "solid"] as const;
type Renderer = typeof renderers[number];
const rendererInputs = {
  react: /(?:^|\/)(?:(?:packages|@foreign-views)\/react\/src|node_modules\/(?:react|react-reconciler|scheduler))\//,
  solid: /(?:^|\/)(?:(?:packages|@foreign-views)\/solid\/src|node_modules\/solid-js)\//,
};

// Optional peers must not even be resolved. An unused renderer still breaks
// a single-renderer project if the bundler has to load it before pruning it.
function expectRenderer(graph: Bun.BuildMetafile, selected?: Renderer) {
  const inputs = Object.keys(graph.inputs);
  for (const renderer of renderers) {
    const matches = inputs.filter(path => rendererInputs[renderer].test(path));
    if (renderer === selected) expect(matches.length).toBeGreaterThan(0);
    else expect(matches).toEqual([]);
  }
}

test("every host tag has a renderer and a release selection rule", async () => {
  expect(Object.values(kindsByName).sort()).toEqual(kinds.filter(k => k !== "native" && k !== "root").sort());
  const navigation = ["splitView", "splitPane", "toolbar", "toolbarGroup",
    "sidebar", "sidebarSection", "sidebarItem", "sidebarFooter"];
  for (const name of componentNames) {
    const kind = kindsByName[name];
    const window = navigation.includes(kind);
    const flag = window ? "NAVIGATION" : kind.toUpperCase();
    if (!window && kind !== "zstack") expect(optionalKinds.some(value => value === kind)).toBeTrue();
    const owner = toolkitFor(name);
    expect(owner, name).toBe(window ? "appkit" : kind === "metal" ? "metal" : "swiftui");
    for (const renderer of [undefined, ...renderers]) {
      const path = renderer ? owner + "/" + renderer : owner;
      const graph = await bundle(use(path, name));
      expectRenderer(graph, renderer);
      // Both JSX reconcilers can receive implicit text children. ZStack
      // shares the root implementation, even in an AppKit-only host.
      const wanted = new Set(renderer ? ["TEXT"] : []);
      if (kind !== "zstack") wanted.add(flag);
      expect(kept(graph), path + "." + name).toEqual([...wanted].sort());
    }
  }
}, 20_000);

test("each AppKit definition and constructor retains exactly its own native registration", async () => {
  const controls = {
    APPKIT_STACK: ["stack", "NSStackView", "row", "column"], APPKIT_SPLIT: ["split", "NSSplitView"],
    APPKIT_SPACER: ["spacer", "NSSpacer"], APPKIT_DIVIDER: ["divider", "NSDivider"],
    APPKIT_LABEL: ["label", "NSTextField"], APPKIT_SYMBOL: ["symbol", "NSImageView"],
    APPKIT_BUTTON: ["button", "NSButton"], APPKIT_SEGMENTS: ["segments", "NSSegmentedControl"],
    APPKIT_OPEN: ["openButton", "OpenFileButton"], APPKIT_SEARCH: ["search", "NSSearchField"],
    APPKIT_EDITOR: ["editor", "NSTextView"], APPKIT_TABLE: ["table", "NSTableView"],
    APPKIT_PAGED_TABLE: ["pagedTable", "PagedTableView"], SUMMARY_LIST: ["summaryList", "SummaryListView"],
  };
  const registry = await Bun.file(resolve(import.meta.dir, "../..", nativeSources, "ForeignViewsNative/BuiltinModules.swift")).text();
  expect(registry.match(/registry\.register\("appkit\./g)).toHaveLength(Object.keys(controls).length);
  for (const [flag, names] of Object.entries(controls)) {
    expect(registry).toContain("#if !FV_OMIT_" + flag + "\n        try registry.register(");
    for (const name of names) expect(kept(await bundle(use("appkit", name))), name).toEqual([flag]);
  }
  expect(kept(await bundle(use("appkit", "packRows")))).toEqual([]);
}, 15_000);

test("live branches retain an indirect list but drop unused imports across toolkits", async () => {
  for (const renderer of renderers) {
    const code = `import { createRoot } from "@foreign-views/${renderer}";
      import { List as Rows, Image, Menu } from "@foreign-views/swiftui/${renderer}";
      import { SplitView } from "@foreign-views/appkit/${renderer}";
      import { MetalView } from "@foreign-views/metal/${renderer}";
      console.log(createRoot, globalThis.switcher ? Image : Rows)`;
    const graph = await bundle(code, false);
    expect(kept(graph)).toEqual(["IMAGE", "LIST", "TEXT"]);
    expectRenderer(graph, renderer);
  }
  const combined = await bundle(`import { SplitView, summaryList } from "@foreign-views/appkit";
    import { MetalView } from "@foreign-views/metal"; console.log(SplitView, summaryList, MetalView)`);
  expect(kept(combined)).toEqual(["METAL", "NAVIGATION", "SUMMARY_LIST"]);
  expectRenderer(combined);
});

test("dynamic namespace access retains only the chosen toolkit and renderer", async () => {
  const swiftui = optionalKinds.filter(kind => kind !== "metal").map(kind => kind.toUpperCase()).sort();
  for (const renderer of renderers) {
    for (const [path, flags] of [
      [renderer, ["TEXT"]],
      ["appkit/" + renderer, ["NAVIGATION", "TEXT"]],
      ["metal/" + renderer, ["METAL", "TEXT"]],
      ["swiftui/" + renderer, swiftui],
    ] as const) {
      const graph = await bundle(`import * as UI from "@foreign-views/${path}"; console.log(UI[process.argv[2]])`);
      expect(kept(graph), path).toEqual([...flags]);
      expectRenderer(graph, renderer);
    }
  }
});

test("JavaScriptCore uses the actual production graph including both Mail lists", async () => {
  for (const name of ["pulse", "pulse-solid", "mail"]) {
    const { metafile } = await compileWindow("apps/" + name + "/src/main.ts", name === "pulse-solid");
    expect(metafile).toBeDefined();
    expectRenderer(metafile!, name === "pulse-solid" ? "solid" : "react");
    const common = ["ACTION", "HSTACK", "SPACER", "SYMBOL", "TEXT", "VSTACK"];
    const additional = name === "mail"
      ? ["NAVIGATION", "SUMMARY_LIST", "LIST", "SCROLL", "DIVIDER", "MENU", "BUTTON", "FIELD"]
      : ["SLIDER"];
    expect(kept(metafile!)).toEqual([...common, ...additional].sort());
  }
});

test("label benchmarks ship only their own renderer and native controls", async () => {
  for (const [entry, renderer, expected] of [
    ["bundle-size/TinyWindow/main.ts", "react", ["TEXT"]],
    ["launch/react.tsx", "react", ["TEXT"]],
    ["launch/solid.tsx", "solid", ["TEXT"]],
    ["launch/swiftui.ts", undefined, ["TEXT"]],
    ["launch/appkit.ts", undefined, ["APPKIT_LABEL", "APPKIT_STACK"]],
  ] as const) {
    const { metafile } = await compileWindow("benchmarks/" + entry, renderer === "solid");
    expect(metafile).toBeDefined();
    expectRenderer(metafile!, renderer);
    expect(kept(metafile!), entry).toEqual([...expected]);
  }
});

test("unrecognized or malformed graphs keep the full host and flags stay on the SDK target", async () => {
  expect(nativeOmissions()).toEqual([]);
  expect(nativeOmissions(await bundle('console.log("no known SDK inputs")'))).toEqual([]);
  const graph = await bundle(use("swiftui/react", "Text"));
  expect(nativeOmissions({ ...graph, inputs: {} })).toEqual([]);
  const output = Object.values(graph.outputs)[0];
  const text = Object.keys(output.inputs).find(path => path.endsWith("core/src/tags/text.ts"))!;
  expect(output.inputs[text].bytesInOutput).toBeGreaterThan(0);
  const contribution = output.inputs[text];
  delete output.inputs[text];
  expect(nativeOmissions(graph)).toEqual([]);
  delete graph.inputs[text];
  expect(nativeOmissions(graph)).toEqual([]);
  output.inputs[text] = contribution;
  expect(nativeOmissions(graph)).toEqual([]);
  const malformed = await bundle(use("swiftui/react", "Text"));
  Object.values(malformed.outputs)[0].inputs[text] = { bytesInOutput: -1 };
  expect(nativeOmissions(malformed)).toEqual([]);
  expect(nativeOmissions(graph)).toEqual([]);
  const full = packageSource(["AppViews"]);
  const reduced = packageSource(["AppViews"], [], true, ["FV_OMIT_NAVIGATION", "FV_OMIT_WEB"]);
  expect(full).not.toContain("FV_OMIT");
  expect(reduced.split("\n").filter(line => line.includes("FV_OMIT"))).toEqual([
    expect.stringContaining('.target(name: "ForeignViewsNative"'),
  ]);
  expect(reduced).toContain('.define("FV_OMIT_NAVIGATION")');
  expect(reduced).toContain('.define("FV_OMIT_WEB")');
});

test("a misspelled full-host switch never silently builds a reduced app", () => {
  const failed = Bun.spawnSync([process.execPath, resolve(import.meta.dir, "../cli/build.ts"), "-all-native"]);
  expect(failed.exitCode).not.toBe(0);
  expect(failed.stderr.toString()).toContain("--all-native");
});
