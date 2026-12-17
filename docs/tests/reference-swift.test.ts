import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { nativeSources } from "../../packages/core/src/native-paths";
import { swiftPages, swiftReference } from "../scripts/reference/swift";
import {
  checkedSwiftSnapshot, normalizeSwiftGraphs, products, repo, swiftSourceHash,
} from "../scripts/reference/swift-graph";
import { apps } from "../src/apps-data";
import { lessons } from "../src/guides";
import { memberId, pageId, type ApiPage } from "../src/reference/model";

const entries = (page: ApiPage) => page.sections.flatMap(section => section.entries);

test("the portable reference covers every Swift declaration once with a stable, reachable link", async () => {
  const { symbols } = checkedSwiftSnapshot();
  const pages = await swiftPages();
  expect(await swiftPages()).toEqual(pages);
  expect(pages).toHaveLength(27);
  expect(symbols).toHaveLength(127);
  expect(symbols.filter(s => s.requirement)).toHaveLength(32);
  expect(symbols.filter(s => s.defaultFor)).toHaveLength(10);
  expect(symbols.filter(s => s.extension === "Swift")).toHaveLength(6);
  expect(symbols.filter(s => s.module === "ForeignViewsEmbedded")).toHaveLength(14);
  expect(symbols.filter(s => s.module === "ForeignViewsModules")).toHaveLength(113);
  expect(JSON.stringify(symbols)).not.toMatch(/file:\/\/|\/Users\/|::SYNTHESIZED::/);
  expect(pages.flatMap(entries).map(e => e.source + " " + e.signature).sort())
    .toEqual(symbols.map(s => s.source + " " + s.signature).sort());

  const ids = new Set(pages.map(p => pageId(p.path)));
  const destinations = new Set<string>();
  const tasks = new Map([
    ["NativeControllerComponent", "module-controller"], ["NativeSwiftComponent", "module-swift"],
    ["NativeCommandComponent", "module-commands"], ["NativeComponent", "module-appkit"],
    ["NativeService", "module-services"], ["UnixMilliseconds", "module-pickers"], ["NativeRegistrar", "module-build"],
  ]);
  const guides = new Set([...lessons.map(page => page.id), ...tasks.values()]);
  const sources = new Set<string>();
  for (const page of pages) {
    expect(page.path).toMatch(/^api\/swift\/foreign-views-(modules|embedded)\/[a-z0-9-]+$/);
    expect(page.group).toBe("Swift");
    const links = page.links!.flatMap(link => "id" in link ? [link.id] : []);
    expect(links.some(id => guides.has(id)), page.title).toBeTrue();
    if (tasks.has(page.title)) expect(links, page.title).toContain(tasks.get(page.title)!);
    expect(page.summary.length).toBeGreaterThan(15);
    expect(page.examples?.[0]?.language).toBe("swift");
    expect(page.examples?.[0]?.code).toContain(page.imports![0]);
    expect(page.links?.some(link => "source" in link && /^(apps|packages\/native\/Tests)\//.test(link.source))).toBeTrue();
    for (const entry of entries(page)) {
      const id = memberId(pageId(page.path), entry.key);
      expect(ids.has(id), id).toBeFalse();
      ids.add(id);
      expect(entry.summary.length, id).toBeGreaterThan(20);
      expect(entry.role, id).toBeTruthy();
      expect(entry.source).toMatch(/^packages\/native\/src\/ForeignViews(Modules|Embedded)\/.+\.swift#L[1-9]\d*$/);
      expect(entry.terms?.length).toBeGreaterThan(0);
      sources.add(entry.source!);
    }
    for (const link of [...page.links ?? [], ...entries(page).flatMap(e => e.links ?? [])]) {
      if ("id" in link) destinations.add(link.id);
      if ("source" in link) sources.add(link.source);
    }
  }
  expect(ids.size).toBe(27 + 127);
  const targets = new Set([...ids, ...guides, ...apps.map(app => app.id)]);
  for (const id of destinations) expect(targets.has(id), id).toBeTrue();
  for (const source of sources) {
    const [path, line = "1"] = source.split("#L");
    expect(readFileSync(join(repo, path), "utf8").split("\n")[Number(line) - 1]?.trim(), source).toBeTruthy();
  }
});

test("Swift extension constraints, overloads, protocol defaults and debug-only hooks stay distinct", async () => {
  const pages = await swiftPages();
  const page = (name: string) => pages.find(p => p.title === name)!;
  const find = (name: string, key: string) => entries(page(name)).find(e => e.key === key)!;
  const prepare = find("NativeComponent", "prepare-data-previous");
  const helper = find("NativeComponent", "prepare-data-previous-default");
  expect(prepare.terms).toContain("NativeComponent.prepare");
  expect(prepare.role).toBe("Requirement");
  expect(helper.role).toBe("Default implementation");
  expect(helper.details?.join(" ")).toContain("Self.Options == Self.State");
  expect(helper.links?.[0]).toMatchObject({ id: "api-swift-foreign-views-modules-native-component--prepare-data-previous" });
  expect(find("NativeComponent", "command-handler").role).toBe("Requirement");
  expect(find("NativeComponent", "command-handler-default").details?.join(" ")).toContain("Self.Command == NoNativeCommand");
  expect(find("NativeCommandComponent", "command").role).toBe("Associated type");
  expect(find("NativeCommandComponent", "command-handler").role).toBe("Type property");
  expect(find("NativeCommandComponent", "perform").role).toBe("Requirement");
  expect(find("NativeControllerComponent", "view-default").links?.[0])
    .toMatchObject({ id: "api-swift-foreign-views-modules-native-object--view" });
  expect(find("NativeFieldValue", "array-validate-native").details?.join(" ")).toContain("Element: NativeFieldValue");
  expect(find("NativeFieldValue", "array-validate-native").terms).toContain("Swift.Array.validateNative");
  expect(find("NativeFieldValue", "optional-validate-native").terms).toContain("Optional.validateNative");
  expect(find("NativeChildren", "item-id").terms).toContain("NativeChildren.Item.id");
  expect(find("NativeServiceOperation", "init-value").signature).toContain("throws -> T");
  expect(find("NativeServiceOperation", "init-void").signature).toContain("throws -> Void");
  expect(find("ForeignView", "init-input-on-message").signature).toContain("where Failure == Text");
  expect(find("ForeignView", "declaration").signature).toContain(">: View where");
  expect(page("EmbeddedDebug").context).toContain("Debug only");
});

test("the editor gets the missing Swift ID when the graph gains or loses a declaration", () => {
  const snapshot = checkedSwiftSnapshot();
  const member = snapshot.symbols.find(s => s.name === "NativeObject.view")!;
  snapshot.symbols.push({ ...member, name: "NativeObject.testProbe", id: "test-probe" });
  expect(() => swiftReference(snapshot)).toThrow("api-swift-foreign-views-modules-native-object--test-probe");
  snapshot.symbols = snapshot.symbols.filter(s => s.name !== "NativeObject.testProbe" && s.name !== "NativeBudget.take()");
  expect(() => swiftReference(snapshot)).toThrow("Unknown Swift member on NativeBudget");
});

function fixture(check: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "foreign-views-swift-docs-"));
  try {
    writeFileSync(join(root, "Package.swift"), "// fixture");
    for (const product of products) mkdirSync(join(root, nativeSources, product), { recursive: true });
    check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("portable builds detect additions, moves and edits in either public target and manifest changes", () => {
  fixture(root => {
    const file = join(root, "docs/reference/swift/symbols.json");
    mkdirSync(dirname(file), { recursive: true });
    const save = () => writeFileSync(file, JSON.stringify({ ...checkedSwiftSnapshot(), sourceHash: swiftSourceHash(root) }));
    const stale = () => expect(() => checkedSwiftSnapshot(root)).toThrow("Swift reference is stale");
    save();
    expect(checkedSwiftSnapshot(root).sourceHash).toBe(swiftSourceHash(root));
    for (const product of products) {
      const source = join(root, nativeSources, product, "Nested", "Example.swift");
      mkdirSync(dirname(source));
      writeFileSync(source, "public struct Example {}\n");
      stale();
      save();
      writeFileSync(source, "public struct Changed {}\n");
      stale();
      save();
      renameSync(source, source + ".moved.swift");
      stale();
      save();
    }
    writeFileSync(join(root, "Package.swift"), "// different platform");
    stale();
  });
});

test("normalization merges extension graphs by precise ID and drops unsupported symbol noise", () => {
  fixture(root => {
    const file = join(root, nativeSources, "ForeignViewsModules/Field.swift");
    writeFileSync(file, "extension Int { public func test() {} }\n");
    const symbol = {
      kind: { identifier: "swift.method" }, identifier: { precise: "s:test" },
      pathComponents: ["Int", "test()"], accessLevel: "public",
      declarationFragments: [{ spelling: "func test()" }],
      location: { uri: pathToFileURL(file).href, position: { line: 0 } },
      swiftExtension: { extendedModule: "Swift" },
      availability: [{ domain: "macOS", introduced: { major: 26, minor: 1 } }],
    };
    function graph(name: string, symbols: object[]) {
      const module = { name: name.split("@")[0], platform: { operatingSystem: { minimumVersion: { major: 26 } } } };
      writeFileSync(join(root, name + ".symbols.json"), JSON.stringify({
        metadata: { generator: "fixture" }, module, symbols, relationships: [],
      }));
    }
    graph("ForeignViewsEmbedded", []);
    graph("ForeignViewsModules", [
      { ...symbol, location: undefined }, { ...symbol, identifier: { precise: "s:x::SYNTHESIZED::y" } },
      { ...symbol, accessLevel: "internal", identifier: { precise: "s:hidden" } },
    ]);
    graph("ForeignViewsModules@Swift", [symbol, symbol]);
    const result = normalizeSwiftGraphs(root, root);
    expect(result.symbols).toHaveLength(1);
    expect(result.symbols[0]).toMatchObject({
      name: "Int.test()", source: "packages/native/src/ForeignViewsModules/Field.swift#L1",
      availability: ["macOS 26.1+"], extension: "Swift",
    });
    graph("ForeignViewsModules", [symbol]);
    expect(normalizeSwiftGraphs(root, root)).toEqual(result);
  });
});
