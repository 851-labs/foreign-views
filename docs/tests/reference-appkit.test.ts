import { beforeAll, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";
import { appkitPages } from "../scripts/reference/appkit";
import type { ApiPage } from "../src/reference/model";

const root = resolve(import.meta.dir, "../..");
const sdk = "@foreign-views/appkit";
type Descriptor = { name: string; props: object; events: object; commands?: object; binary?: boolean };
let pages: ApiPage[];
let descriptors: Map<string, Descriptor>;

beforeAll(async () => {
  pages = await appkitPages();
  const exports = await import(sdk);
  descriptors = new Map(Object.entries(exports).filter((pair): pair is [string, Descriptor] => {
    const value = pair[1] as Partial<Descriptor> | undefined;
    return !!(value?.props && value.events && value.name?.startsWith("appkit."));
  }));
}, 15_000);

function descriptor(page: ApiPage) {
  return page.sections.find(section => section.key === "descriptor")!.entries[0].key;
}

test("every registered AppKit control has a page covering its actual descriptor and command names", async () => {
  expect(pages.map(descriptor).sort()).toEqual([...descriptors.keys()].sort());
  expect(new Set(pages.map(p => p.path)).size).toBe(14);
  for (const page of pages) {
    const def = descriptors.get(descriptor(page))!;
    expect(page.terms).toContain(def.name);
    const entries = page.sections.flatMap(s => s.entries);
    const keys = new Set(entries.map(e => e.key));
    expect(keys.size).toBe(entries.length);
    for (const key of [...Object.keys(def.props), ...Object.keys(def.events), ...(def.binary ? ["data"] : [])]) {
      const entry = entries.find(e => e.key === key);
      expect(entry?.signature, page.title + "." + key).toContain(key);
      expect(entry?.summary).toBeTruthy();
    }
    expect(entries.find(e => e.key === "command")?.members?.map(m => m.key) ?? []).toEqual(Object.keys(def.commands ?? {}));
    for (const link of page.links ?? []) {
      if ("source" in link) expect(await Bun.file(resolve(root, link.source.split("#")[0])).exists(), link.source).toBeTrue();
    }
  }
});

test("AppKit examples link to their source app and the corresponding guide", () => {
  for (const [name, guide, app] of [
    ["NSButton", "appkit", "swatchbook"],
    ["NSTableView", "lists", "logbook"],
    ["SummaryListView", "lists", "mail"],
  ]) {
    const page = pages.find(p => p.title === name)!;
    expect(page.examples?.[0].language).toBe("ts");
    const ids = page.links?.flatMap(link => "id" in link ? [link.id] : []);
    expect(ids, name).toContain(guide);
    expect(ids, name).toContain(app);
  }
});

test("constructor types distinguish controlled fields, direct arguments and raw descriptor fields", () => {
  function section(name: string, key: string) {
    return pages.find(p => p.title === name)!.sections.find(s => s.key === key)!.entries;
  }
  expect(section("NSDivider", "create")[0].signature).toBe("new NSDivider(vertical?: boolean)");
  expect(section("NSStackView", "options").find(e => e.key === "align")!.signature).toContain('"fill"');
  expect(section("NSSegmentedControl", "options").find(e => e.key === "selected")!.signature).toBe("selected?: number");
  expect(section("NSSearchField", "events")[0].signature).toContain("edit: NativeEdit");
  expect(section("NSTableView", "options").find(e => e.key === "columns")!.signature).toBe("columns: readonly TableColumn[]");
  expect(section("NSTableView", "descriptor").map(e => e.key)).toEqual(["table", "columnSpec", "revision", "data"]);
  expect(section("PagedTableView", "descriptor").find(e => e.key === "onRequest")!.role).toBe("Managed callback");
});

test("each AppKit example satisfies the development entry contract and type checks against the checkout", () => {
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile).config;
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const host = ts.createCompilerHost(options);
  const sources = new Map(pages.map(p => [
    resolve(root, "example-" + p.title + ".ts"),
    p.examples![0].code + `
const checkOptions: import("@foreign-views/appkit").WindowOptions = windowOptions;
const checkView: import("@foreign-views/appkit").View = App();`,
  ]));
  host.readFile = file => sources.get(file) ?? ts.sys.readFile(file);
  const program = ts.createProgram([...sources.keys(), ...config.files.map((f: string) => resolve(root, f))], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program).map(d =>
    d.file?.fileName + " " + ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  expect(diagnostics).toEqual([]);
}, 20_000);

type Node = { sent: { nativeType: string; nativeConfig: string; nativeData?: Uint8Array }; children: Node[] };
type Host = { nodes(kind: "native"): Node[]; send(node: Node, kind: "native", value: string, revision: number): void;
  unmount(): void; errors: unknown[] };

test("mount every published example in memory and exercise the documented callbacks", async () => {
  const { mount } = await import(sdk + "/testing");
  const entry = resolve(root, "App.ts");
  for (const page of pages) {
    // Match the development runner's module boundary without starting a window.
    const bundle = await Bun.build({
      entrypoints: [entry], files: { [entry]: page.examples![0].code },
      target: "node", format: "cjs", external: ["@foreign-views/*"],
    });
    const mod = { exports: {} as { default: () => unknown } };
    new Function("module", "exports", "require", await bundle.outputs[0].text())(mod, mod.exports, createRequire(entry));
    const host: Host = mount(mod.exports.default());
    try {
      const find = (name: string) => host.nodes("native").find(n => n.sent.nativeType === descriptors.get(name)!.name)!;
      const config = (name: string) => JSON.parse(find(name).sent.nativeConfig);
      const send = (name: string, action: string, value?: unknown, revision = 0) =>
        host.send(find(name), "native", JSON.stringify({ name: action, value }), revision);
      const key = descriptor(page);
      expect(find(key), page.title).toBeTruthy();
      switch (key) {
        case "split":
          expect(config(key).position).toBe(200);
          expect(find(key).children).toHaveLength(2);
          break;
        case "spacer":
          expect(find(key).sent).toMatchObject({ minWidth: 12, grow: true });
          break;
        case "divider":
          expect(config(key).vertical).toBeFalse();
          break;
        case "label":
          expect(JSON.parse(find("stack").children[1].sent.nativeConfig)).toMatchObject({ text: "FV-2048", selectable: true, mono: true });
          break;
        case "symbol":
          expect(config(key).icon).toBe("checkmark.circle.fill");
          expect(find(key).sent).toMatchObject({ accessibilityHidden: true });
          break;
        case "stack": {
          const steps = find("stack").children[0];
          const previous = [...steps.children];
          send("button", "onPress");
          expect(steps.children[0]).toBe(previous[1]);
          break;
        }
        case "button":
          send(key, "onPress");
          expect(config("label").text).toBe("1");
          break;
        case "segments":
          send(key, "onChange", 2, 1);
          expect(config("label").text).toBe("Month");
          break;
        case "openButton":
          send(key, "onOpen", "/example.txt");
          expect(config("label").text).toBe("/example.txt");
          break;
        case "search":
          send(key, "onChange", ".png", 1);
          send(key, "onChange", ".md", 2);
          await Bun.sleep(1);
          expect(config("label").text).toBe("Guide.md, Notes.md");
          break;
        case "editor":
          send(key, "onChange", "Revision", 1);
          expect(config(key).text).toBe("Revision");
          send("button", "onPress");
          expect(config(key)).toMatchObject({ text: "", reset: 1 });
          break;
        case "table":
          send("search", "onChange", "bea", 1);
          send("search", "onSubmit", "bea");
          expect(config(key)).toMatchObject({ query: "bea", focusToken: 1 });
          break;
        case "pagedTable":
          send("button", "onPress");
          expect(config(key).targetRow).toBe(999_999);
          send(key, "onRequest", 999_936, 1);
          await Bun.sleep(1);
          expect(new TextDecoder().decode(find(key).sent.nativeData)).toContain("Entry 1000000");
          break;
        case "summaryList":
          send(key, "onSelect", 7, 1);
          send(key, "onAction", { id: 7, action: "read" }, 1);
          expect(JSON.parse(config(key).marks)).toEqual([{ id: 7, unread: false }]);
          expect(config(key).selection).toBe(7);
          break;
        default:
          throw Error("Add an example check for " + key);
      }
      expect(host.errors).toEqual([]);
    } finally { host.unmount(); }
  }
}, 15_000);
