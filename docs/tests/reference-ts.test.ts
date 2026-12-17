import { beforeAll, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { componentNames, toolkitFor } from "../../packages/core/src/describe";
import { checkTypeScriptCoverage, typescriptReference, typescriptPages } from "../scripts/reference/typescript";
import { memberId, pageId, type ApiEntry } from "../src/reference/model";

const root = resolve(import.meta.dir, "../..");
let inventory: ReturnType<typeof typescriptReference>;
const byId = new Map<string, ApiEntry>();

beforeAll(() => {
  inventory = typescriptReference();
  for (const page of inventory.pages) {
    for (const entry of page.sections.flatMap(s => s.entries)) {
      byId.set(memberId(pageId(page.path), entry.key), entry);
    }
  }
}, 20_000);

function entry(path: string, key: string) {
  return byId.get(memberId(pageId("api/packages/" + path), key))!;
}

test("package manifests, reviewed exports and page anchors agree", () => {
  const { pages, records } = inventory;
  const specifiers: string[] = [];
  for (const dir of readdirSync(resolve(root, "packages"), { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith(".")) continue;
    const manifest = JSON.parse(readFileSync(resolve(root, "packages", dir.name, "package.json"), "utf8"));
    if (manifest.name === "@foreign-views/native") {
      expect(manifest.private).toBeTrue();
      expect(manifest.exports).toBeUndefined();
      continue;
    }
    for (const key of Object.keys(manifest.exports)) specifiers.push(manifest.name + key.slice(1));
  }
  expect(pages.map(p => p.title).sort()).toEqual(specifiers.sort());
  expect(pages.every(p => p.group === "Packages" && p.terms?.includes(p.title) && p.summary)).toBeTrue();
  expect([...byId.keys()].sort()).toEqual(records.map(r => r.id).sort());
  expect(() => checkTypeScriptCoverage(records)).not.toThrow();
  for (const r of records) {
    const e = byId.get(r.id)!;
    expect(e.terms).toContain(r.specifier);
    expect(e.imports).toHaveLength(1);
    if (r.id !== r.canonical) {
      expect(e.members).toBeUndefined();
      expect(e.links?.some(l => "id" in l && l.id === r.canonical)).toBeTrue();
      expect(byId.has(r.canonical)).toBeTrue();
    }
  }
});

test("package links point to the relevant framework and the canonical NSWindow declaration", () => {
  for (const [name, guide, app] of [
    ["appkit", "appkit", "logbook"], ["react", "react", "pulse"], ["solid", "solid", "pulse-solid"],
    ["core/inspect/client", "inspector", "inspect-demo"],
  ]) {
    const page = inventory.pages.find(p => p.title === "@foreign-views/" + name)!;
    const ids = page.links!.flatMap(link => "id" in link ? [link.id] : []);
    expect(ids, name).toContain(guide);
    expect(ids, name).toContain(app);
    if (name === "appkit") {
      expect(ids).toContain("api-packages-appkit--NSWindow");
      expect(entry(name, "NSWindow").links?.some(link => "id" in link && link.id === "windows")).toBeTrue();
    }
  }
});

test("each toolkit owns its JSX bindings separately from constructors and renderer helpers", () => {
  for (const renderer of ["react", "solid"]) {
    const root = inventory.pages.find(p => p.path === "api/packages/" + renderer)!;
    expect(entry(renderer, "hostComponent").signature).toContain("kind: (typeof tags)[Name]");
    expect(entry(renderer, "nativeComponent").signature).toContain("NativeDefinition");
    for (const name of componentNames) {
      const toolkit = toolkitFor(name);
      const path = toolkit + "/" + renderer;
      const binding = entry(path, name);
      expect(binding.imports).toEqual(['import { ' + name + ' } from "@foreign-views/' + path + '";']);
      expect(binding.signature).toContain('ComponentProps<' + (renderer === "react" ? "ReactNode" : "JSX.Element") + '>["' + name + '"]');
      expect(binding.signature).not.toBe(entry(toolkit, name).signature);
      expect(entry(renderer, name)).toBeUndefined();
      expect(root.links).toContainEqual({ id: pageId("api/packages/" + path), title: "@foreign-views/" + path });
    }
    const path = "swiftui/" + renderer;
    for (const name of ["List", "ListProps", "FixedRows"]) {
      expect(entry(path, name).source).toStartWith("packages/swiftui/src/" + renderer + "-list.ts");
      expect(entry(renderer, name)).toBeUndefined();
    }
    expect(entry(path, "ListProps").imports).toEqual(['import type { ListProps } from "@foreign-views/' + path + '";']);
    const children = entry(path, "ListProps").members!.find(m => m.key === "children")!;
    expect(children.signature).toContain(renderer === "react" ? "index: number" : "index: Accessor<number>");
    expect(children.summary).toContain(renderer === "react" ? "React" : "accessors");
  }
});

test("toolkit discovery and platform types link to the original declarations", () => {
  expect(entry("core/describe", "Description").members?.find(m => m.key === "toolkit")?.signature)
    .toBe("toolkit: ReturnType<typeof toolkitFor>");
  expect(entry("core/describe", "toolkitFor").signature).toContain("name: ComponentName");
  for (const [name, toolkit] of [["MetalProps", "metal"], ["WebProps", "swiftui"], ["Wave", "swiftui"]]) {
    expect(entry(toolkit, name).links?.[0]).toMatchObject({ id: "api-packages-core--" + name });
    expect(entry("react", name)).toBeUndefined();
    expect(entry("solid", name)).toBeUndefined();
  }
});

test("all public signatures, explanations and declaration lines are available offline", () => {
  const lines = new Map<string, number>();
  const errors: string[] = [];
  for (const [id, entry] of byId) {
    const children = entry.members ?? [];
    if (new Set(children.map(m => m.key)).size !== children.length) errors.push("Duplicate member on " + id);
    for (const item of [entry, ...children]) {
      const key = memberId(id, item.key);
      if (!/^[A-Za-z0-9_-]+$/.test(item.key)) errors.push("Invalid key " + key);
      if (!item.signature?.trim() || !item.summary.trim()) errors.push("Empty signature or description on " + key);
      const match = item.source?.match(/^(packages\/[^#]+)#L([0-9]+)$/);
      if (!match) { errors.push("Missing declaration line on " + key); continue; }
      const [, path, line] = match;
      if (!lines.has(path)) lines.set(path, readFileSync(resolve(root, path), "utf8").split("\n").length);
      if (+line < 1 || +line > lines.get(path)!) errors.push("Invalid declaration line on " + key);
    }
  }
  expect(errors).toEqual([]);
  expect(/\/Users\/|node_modules\/|\(Anonymous class\)/.test(JSON.stringify(inventory))).toBeFalse();
});

test("each printed import compiles against the SDK with verbatimModuleSyntax", () => {
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile).config;
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const host = ts.createCompilerHost({ ...options, verbatimModuleSyntax: true });
  const fixtures = new Map(inventory.records.map((r, index) => {
    const statement = byId.get(r.id)!.imports![0];
    // Give every import its own scope. In particular, the same symbol may be
    // a runtime class on one path and a type-only re-export on another.
    // Namespace access prevents an unrelated global (e.g. Response)
    // from satisfying the value check for a type-only name.
    const usage = r.kind === "type"
      ? 'import * as sdk from "' + r.specifier + '";\n// @ts-expect-error Type-only export.\nvoid sdk.' + r.name + ";"
      : "void " + r.name + ";";
    return [resolve(root, "consume-" + index + ".ts"), statement + "\n" + usage];
  }));
  host.readFile = file => fixtures.get(file) ?? ts.sys.readFile(file);
  const program = ts.createProgram([...fixtures.keys(), ...config.files.map((f: string) => resolve(root, f))], options, host);
  const errors = ts.getPreEmitDiagnostics(program).map(diagnostic => {
    const file = diagnostic.file?.fileName;
    return (file && fixtures.get(file) || file) + "\n" + ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
  });
  expect(errors).toEqual([]);
}, 20_000);

test("type-only stars, overloaded aliases, namespace members and export assignments retain their contracts", () => {
  for (const name of ["RequestError", "maxRequest", "maxResponse"]) {
    const e = entry("core/inspect/client", name);
    expect(e.imports![0]).toBe('import type { ' + name + ' } from "@foreign-views/core/inspect/client";');
    expect(e.members?.find(m => m.key === "constructor")).toBeUndefined();
  }
  expect(entry("core", "Instance").role).toBe("Class");
  expect(entry("solid", "Instance").role).toBe("Type re-export");
  expect(entry("solid", "effect").signature?.match(/function effect</g)).toHaveLength(2);
  expect(entry("solid/client", "runtime").signature).toContain("export = runtime");
  expect(entry("solid/client", "runtime").terms).toContain("createSignal");
  expect(entry("solid/jsx-runtime", "JSX").members?.map(m => m.key).sort()).toEqual(["Element", "ElementChildrenAttribute", "IntrinsicElements"]);
  expect(entry("solid/jsx-dev-runtime", "JSX").links?.[0]).toMatchObject({ id: "api-packages-solid-jsx-runtime--JSX" });
  expect(entry("core/tags", "Action").summary).not.toBe(entry("core/inspect/client", "Action").summary);
});

test("public inherited methods, generics, factory arguments and union alternatives survive extraction", () => {
  const member = (pkg: string, type: string, key: string) => entry(pkg, type).members?.find(m => m.key === key);
  expect(member("core/testing", "TestClock", "after")?.role).toBe("From Clock");
  expect(member("core", "View", "set")?.signature).toContain("Partial<P>");
  expect(member("core", "ModuleView", "set")?.signature).toContain("Partial<NativeProps<D>>");
  expect(member("core", "ModuleView", "command")?.signature).toContain("NativeCommand<D>");
  expect(member("core", "View", "node")).toBeUndefined();
  expect(member("core", "Binding", "subscribe")?.signature).toBe("subscribe: (notify: () => void) => () => void");
  expect(member("core", "Style", "menuBar")?.signature).toBe("menuBar?: MenuBar");
  expect(entry("core", "NativeRecord").signature).toContain("type Value<T, D>");
  expect(member("core", "NativeProps", "data")?.role).toBe("Conditional");
  expect(member("core", "NativeProps", "slots")?.signature).toContain("NativeSlots<D, Child>");
  expect(member("core", "NativeProps", "children")?.signature).toContain("children?: Child");
  expect(member("core", "NativeProps", "binary")).toBeUndefined();
  expect(entry("solid", "nativeComponent").signature).toContain("NativeHandle<D> : Instance");
  expect(entry("core", "kindsByName").signature).toContain("@foreign-views/core/tags");
  expect(member("core/inspect/client", "Query", "cmd")?.signature).toContain('"node"');
  expect(member("core/inspect/client", "Query", "value")?.signature).toBeTruthy();
  expect(member("swiftui", "Button", "constructor")?.signature).toBe('new Button(props: SwiftUIProps["Button"])');
  expect(member("swiftui", "VStack", "constructor")?.signature).toContain("children: readonly View[], props?:");
});

test("the production path is deterministic and rejects new or stale documentation", async () => {
  expect(JSON.stringify(await typescriptPages()) === JSON.stringify(inventory.pages)).toBeTrue();
  const amended = typescriptReference(file => {
    const source = ts.sys.readFile(file);
    return file === resolve(root, "packages/core/src/index.ts") ? source +
      '\nexport const UnreviewedSymbol = 42;\nexport type { View as AlternateView } from "./imperative";' : source;
  });
  expect(amended.records.find(r => r.name === "AlternateView")).toMatchObject({
    canonical: "api-packages-core--View", kind: "type", reviewKey: "core.View",
  });
  expect(() => checkTypeScriptCoverage(amended.records)).toThrow("Missing note or consumer for core.UnreviewedSymbol");
  const stale = inventory.records.filter(r => r.reviewKey !== "metal.MetalView");
  expect(() => checkTypeScriptCoverage(stale)).toThrow("Unexpected note metal.MetalView");
}, 20_000);
