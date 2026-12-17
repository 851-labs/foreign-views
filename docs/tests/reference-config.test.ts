import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateSwift, generateTypeScript, parseModule } from "../../packages/core/src/generator";
import { bindings, loadModules, packageSource } from "../../tools/cli/modules";
import { configPages } from "../scripts/reference/config";
import { configObjects, readConfigSource } from "../scripts/reference/config-schema";
import type { ApiPage } from "../src/reference/model";

function examples(page: ApiPage) {
  return [...(page.examples ?? []), ...page.sections.flatMap(s => s.entries.flatMap(e => e.examples ?? []))]
    .filter(example => example.language === "json").map(example => JSON.parse(example.code));
}

async function temporaryApp(run: (dir: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "foreign views manifest "));
  const dir = join(root, "LibraryApp");
  try {
    await mkdir(join(dir, "src/native"), { recursive: true });
    await run(dir);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test("each manifest field has a unique, deterministic destination and a current validator link", async () => {
  const pages = await configPages();
  expect(await configPages()).toEqual(pages);
  expect(pages.map(page => page.path)).toEqual(["api/config/foreign-views", "api/config/module"]);
  const fields = pages.flatMap(page => page.sections.flatMap(section => section.entries));
  expect(fields.length).toBe(52);
  for (const page of pages) {
    expect(page.links?.some(link => "id" in link && link.id === "native-modules")).toBeTrue();
    const keys = page.sections.flatMap(section => [section.key, ...section.entries.map(entry => entry.key)]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every(key => /^[\w-]+$/.test(key))).toBe(true);
  }
  const paths = new Map<string, string[]>();
  for (const field of fields) {
    const [path, line] = field.source!.split("#L");
    if (!paths.has(path)) paths.set(path, (await readConfigSource(path)).split("\n"));
    expect(paths.get(path)![Number(line) - 1]).toContain(JSON.stringify(field.name));
    expect(field.terms).toContain((field.name === "modules" ? "foreign-views.json." : "module.json.") +
      field.key.replaceAll("-", "."));
  }
});

test("an unreviewed parser addition or removed key fails generation without editing the checkout", async () => {
  const change = (path: string, from: string, to: string) => configPages(async file => {
    const text = await readConfigSource(file);
    return file === path ? text.replace(from, to) : text;
  });
  await expect(change("packages/core/src/swiftui-generator.ts", '"member","literal"', '"member","literal","future"'))
    .rejects.toThrow("Undocumented configuration field views[].initializer.modifiers[].arguments[].future");
  await expect(change("packages/core/src/generator.ts", '"binary","slots"', '"binary"'))
    .rejects.toThrow("Stale configuration field views[].slots");
  await expect(change("tools/cli/modules.ts", 'k !== "modules"', 'k !== "directories"'))
    .rejects.toThrow("Undocumented configuration field project.directories");
});

test("the project example writes both bindings, detects stale output and recovers without compiling Swift", async () => {
  const [project, module] = await configPages();
  const [input] = examples(project), [stepper] = examples(module);
  await temporaryApp(async dir => {
    const projectFile = join(dir, "foreign-views.json"), moduleFile = join(dir, "src/native/module.json");
    const client = join(dir, "src/foreign-views.generated.ts"), swift = join(dir, "src/native/ForeignViews.generated.swift");
    expect(await loadModules(dir)).toEqual([]);
    await writeFile(projectFile, JSON.stringify(input));
    await writeFile(moduleFile, JSON.stringify(stepper));
    await bindings(dir, false);
    expect(await readFile(client, "utf8")).toContain("class SystemStepperView");
    expect(await Bun.file(swift).exists()).toBe(false);
    await expect(bindings(dir, true, true)).rejects.toThrow("Stale generated bindings");
    await bindings(dir, false, true);
    await bindings(dir, true, true);
    const original = await readFile(swift, "utf8");
    expect(original).toContain("SwiftUI.Stepper(");
    stepper.views[0].name = "doc.pages@2";
    await writeFile(moduleFile, JSON.stringify(stepper));
    await expect(bindings(dir, true, true)).rejects.toThrow("Stale generated bindings");
    expect(await readFile(swift, "utf8")).toBe(original);
    await bindings(dir, false, true);
    expect(await readFile(swift, "utf8")).toContain("doc.pages@2");
    expect(await readFile(client, "utf8")).toContain("doc.pages@2");
    await writeFile(projectFile, JSON.stringify({ modules: ["./src/native", "src/native"] }));
    await expect(bindings(dir, true)).rejects.toThrow("Duplicate native module");
  });
});

test("the app loader rejects malformed or ambiguous directory selections", async () => {
  await temporaryApp(async dir => {
    const file = join(dir, "foreign-views.json");
    for (const bad of [null, {}, { modules: "./native" }, { modules: [] }, { modules: Array(129).fill("native") },
      { modules: ["native"], views: [] }]) {
      await writeFile(file, JSON.stringify(bad));
      await expect(loadModules(dir)).rejects.toThrow("List 1–128 module directories");
    }
    for (const path of ["", null, 5, resolve(dir, "native"), "native\0other"]) {
      await writeFile(file, JSON.stringify({ modules: [path] }));
      await expect(loadModules(dir)).rejects.toThrow("relative path");
    }
  });
});

test("local product paths resolve from the module and only that target imports the requested products", async () => {
  const [project, module] = await configPages();
  const config = examples(module).find(example => example.packages);
  await temporaryApp(async dir => {
    await writeFile(join(dir, "foreign-views.json"), JSON.stringify(examples(project)[0]));
    await writeFile(join(dir, "src/native/module.json"), JSON.stringify(config));
    await writeFile(join(dir, "src/native/Panel.swift"), "// fixture");
    await expect(loadModules(dir)).rejects.toThrow("Missing Package.swift for InkLabels");
    const kit = join(dir, "..", "Color Kit");
    await mkdir(kit);
    await writeFile(join(kit, "Package.swift"), "// Presence check only. No SwiftPM invocation.");
    const [loaded] = await loadModules(dir);
    const source = packageSource([loaded.definition.module, "Other"], loaded.links);
    expect(source).toContain('.product(name: "InkLabels"');
    expect(source).toContain('.product(name: "TitleFormat"');
    expect(source).toContain('name: "Other", dependencies: ["ForeignViewsModules"]');
    expect(() => parseModule({ ...config, packages: [{ ...config.packages[0], path: kit }] })).toThrow("relative path");
  });
});

test("accepted declarations cover every module.json key and each parser rejects an extra key", async () => {
  const [, module] = await configPages();
  const shapes = await configObjects();
  shapes.delete("project");
  const seen = new Set<string>();
  const accepted = examples(module);
  for (const name of ["controls", "actions", "native", "initializers", "adapters"]) {
    accepted.push(JSON.parse(await readConfigSource("packages/core/tests/fixtures/" + name + "/module.json")));
  }
  // The SDK fixtures also exercise handwritten binary data and modifier-only
  // actions, slots and bindings. Include those less common field positions.
  accepted.push({
    module: "PreviewKit", sources: ["Thumbnail.swift"], views: [
      { name: "docs.thumbnail@1", type: "Thumbnail", kind: "appkit", binary: true, props: {}, events: {} },
      {
        name: "docs.caption@1", type: "Caption", kind: "swiftui",
        props: { title: "string", visible: "boolean" }, slots: ["details"],
        events: { onVisible: "boolean", onLoad: "void" }, bindings: { visible: "onVisible" },
        initializer: {
          type: "Text", arguments: [{ label: "_", value: "title" }],
          modifiers: [
            { name: "onAppear", arguments: [{ label: "perform", action: "onLoad" }] },
            { name: "popover", arguments: [{ label: "isPresented", binding: "visible" }, { label: "content", slot: "details" }] },
          ],
        },
      },
    ],
  });
  for (const input of accepted) {
    const result = parseModule(input);
    expect(generateTypeScript([result])).toContain("requiredViews");
    expect(generateSwift(result)).toContain("ForeignViewsBindings");
    function inspect(prefix: string, value: unknown) {
      if (!value || typeof value !== "object" || !shapes.has(prefix)) return;
      const extra = "unrecognizedDocsKey";
      Object.assign(value, { [extra]: true });
      expect(() => parseModule(input)).toThrow(/Unexpected key|Invalid AppKit control declaration/);
      Reflect.deleteProperty(value, extra);
      for (const [name, child] of Object.entries(value)) {
        const path = prefix ? prefix + "." + name : name;
        seen.add(path);
        if (Array.isArray(child)) child.forEach(item => inspect(path + "[]", item));
        else if (path === "services[].methods") Object.values(child).forEach(method => inspect(path + ".*", method));
        else inspect(path, child);
      }
    }
    inspect("", input);
  }
  const expected = [...shapes].flatMap(([prefix, shape]) => shape.fields.map(key => prefix ? prefix + "." + key : key));
  expect([...seen].sort()).toEqual(expected.sort());
});

test("production parsers enforce the field combinations in the recovery notes", async () => {
  const [, module] = await configPages();
  const examplesByType = examples(module);
  const [stepper] = examplesByType;
  const base = stepper.views[0];
  const view = (patch: object) => () => parseModule({ ...stepper, views: [{ ...base, ...patch }] });
  expect(view({ name: "appkit.reserved@1" })).toThrow("app-specific");
  expect(view({ bindings: { title: "onChange" } })).toThrow("event of the same type");
  expect(view({ slots: ["caption"], children: false })).toThrow("slots or children");
  expect(view({ commands: { reset: "void" } })).toThrow("retained AppKit");
  expect(view({ initializer: { ...base.initializer, arguments: [] } })).toThrow("Unused initializer fields");
  expect(view({ initializer: { ...base.initializer, minimumMacOS: "27.00" } })).toThrow("minimumMacOS");
  const slider = examplesByType.find(item => item.module === "MixerControls").views[0];
  const control = { ...slider.control, properties: slider.control.properties.toReversed() };
  expect(() => parseModule({ module: "MixerControls", views: [{ ...slider, control }] }))
    .toThrow("range before setting its value");
  const service = examplesByType.find(item => item.services).services[0];
  const method = (patch: object) => () => parseModule({ module: "IndexKit", sources: ["Index.swift"],
    services: [{ ...service, ...patch }] });
  expect(method({ methods: { bad: { input: "Query?", output: "integer" } } })).toThrow("Invalid service method");
  expect(method({ records: { Loop: { value: "Loop" } } })).toThrow("Circular native record");
});

test("the documented count limits accept their upper bound and reject one more item", async () => {
  const [, module] = await configPages();
  const [stepper] = examples(module);
  const view = stepper.views[0];
  const initializer = (count: number, length: number) => () => parseModule({
    ...stepper, views: [{ ...view, initializer: {
      ...view.initializer, modifiers: Array(count).fill({ name: "help", arguments: [{ label: "_", literal: "x".repeat(length) }] }),
    } }],
  });
  expect(initializer(16, 1024)).not.toThrow();
  expect(initializer(17, 1024)).toThrow("up to 16");
  expect(initializer(16, 1025)).toThrow("short Unicode string");
  const dependencies = (count: number) => () => parseModule({
    ...stepper, packages: Array.from({ length: count }, (_, i) => ({ path: "../Lib", product: "Feature" + i })),
  });
  expect(dependencies(128)).not.toThrow();
  expect(dependencies(129)).toThrow("1–128");
  const index = (count: number, depth: number) => () => parseModule({
    module: "IndexKit", sources: ["Index.swift"], services: [{
      type: "BookIndex", name: "doc.index@1",
      methods: Object.fromEntries(Array.from({ length: count }, (_, i) => ["find" + i, { input: "void", output: "Row0" }])),
      records: Object.fromEntries(Array.from({ length: depth }, (_, i) =>
        ["Row" + i, { value: i + 1 === depth ? "integer" : "Row" + (i + 1) }])),
    }],
  });
  expect(index(64, 8)).not.toThrow();
  expect(index(65, 8)).toThrow("1–64");
  expect(index(64, 9)).toThrow("eight levels");
});

test("the two read-only checkout examples have current TypeScript and Swift outputs", async () => {
  const root = resolve(import.meta.dir, "../..");
  expect(await bindings(join(root, "apps/scope"), true)).toHaveLength(1);
  expect(await bindings(join(root, "benchmarks/embedded"), true, true)).toHaveLength(1);
});
