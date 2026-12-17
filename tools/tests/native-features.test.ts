import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { nativeSources } from "../../packages/core/src/native-paths";
import { kinds, kindsByName } from "@foreign-views/core";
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

function use(adapter: string, name: string) {
  return `import { ${name} as Control } from "@foreign-views/${adapter}"; console.log(Control)`;
}

test("every host tag has a renderer and a release selection rule", async () => {
  expect(Object.values(kindsByName).sort()).toEqual(kinds.filter(k => k !== "native" && k !== "root").sort());
  const navigation = ["splitView", "splitPane", "toolbar", "toolbarGroup",
    "sidebar", "sidebarSection", "sidebarItem", "sidebarFooter"];
  for (const [name, kind] of Object.entries(kindsByName)) {
    const window = navigation.includes(kind);
    const flag = window ? "NAVIGATION" : kind.toUpperCase();
    if (!window && kind !== "zstack") expect(optionalKinds.some(value => value === kind)).toBeTrue();
    const owner = window ? "appkit" : kind === "metal" ? "metal" : "swiftui";
    for (const adapter of ["react", "solid", owner]) {
      // Both JSX reconcilers can receive implicit text children. ZStack
      // shares the root implementation, even in an AppKit-only host.
      const wanted = new Set(adapter === owner ? [] : ["TEXT"]);
      if (kind !== "zstack") wanted.add(flag);
      expect(kept(await bundle(use(adapter, name))), adapter + "." + name).toEqual([...wanted].sort());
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

test("live branches, dynamic namespace access, indirect lists and unused exports", async () => {
  for (const adapter of ["solid", "react"]) {
    const code = `import { List as Rows, Image, SplitView, Menu } from "@foreign-views/${adapter}";
      console.log(globalThis.switcher ? Image : Rows)`;
    expect(kept(await bundle(code, false))).toEqual(["IMAGE", "LIST", "TEXT"]);
  }
  expect(kept(await bundle(`import * as UI from "@foreign-views/react"; console.log(UI[process.argv[2]])`)))
    .toEqual(["NAVIGATION", ...optionalKinds.map(k => k.toUpperCase())].sort());
  const combined = await bundle(`import { SplitView, summaryList } from "@foreign-views/appkit";
    import { MetalView } from "@foreign-views/metal"; console.log(SplitView, summaryList, MetalView)`);
  expect(kept(combined)).toEqual(["METAL", "NAVIGATION", "SUMMARY_LIST"]);
});

test("JavaScriptCore uses the actual production graph including both Mail lists", async () => {
  for (const name of ["pulse", "pulse-solid", "mail"]) {
    const { metafile } = await compileWindow("apps/" + name + "/src/main.ts", name === "pulse-solid");
    expect(metafile).toBeDefined();
    const common = ["ACTION", "HSTACK", "SPACER", "SYMBOL", "TEXT", "VSTACK"];
    const additional = name === "mail"
      ? ["NAVIGATION", "SUMMARY_LIST", "LIST", "SCROLL", "DIVIDER", "MENU", "BUTTON", "FIELD"]
      : ["SLIDER"];
    expect(kept(metafile!)).toEqual([...common, ...additional].sort());
  }
});

test("unrecognized or malformed graphs keep the full host and flags stay on the SDK target", async () => {
  expect(nativeOmissions()).toEqual([]);
  expect(nativeOmissions(await bundle('console.log("no known SDK inputs")'))).toEqual([]);
  const graph = await bundle(use("react", "Text"));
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
  const malformed = await bundle(use("react", "Text"));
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
