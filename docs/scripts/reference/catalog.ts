import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import type { Page } from "../../src/navigation";
import type { Section } from "../../src/search";
import { directory, groupFor, groups, libraryPage, sectionKey, stylePage } from "../../src/reference/groups";
import { memberId, pageId, type ApiEntry, type ApiPage, type Link } from "../../src/reference/model";
import { topicsFor } from "../../src/reference/tasks";
import { compiler, macOS, sourceHash } from "../../reference/swift/symbols.json";
import { sharedStyles } from "./components";
import type { TypeScriptRecord } from "./typescript";

const root = resolve(import.meta.dir, "../../..");
const section = (page: Page): Section => ({
  id: page.id, title: page.title, category: page.group, content: page.description, terms: [],
});
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];
const prose = (s: string) => s.replaceAll("`", "");
const list = (page: ApiPage) => page.sections.flatMap(s => s.entries);
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

// One build-only inventory. The browser imports small page summaries, then
// fetches the selected article and (only on demand) the text search index.
export function catalog(input: ApiPage[], records: TypeScriptRecord[], guideIds: Set<string>) {
  const metadata: Page[] = [
    { ...directory, group: "Reference", headings: [] },
    ...groups.map(({ id, path, title, description }) => ({ id, path, title, description, group: "Reference", headings: [] })),
  ];
  const ids = new Set<string>();
  function register(id: string) {
    assert(/^[a-zA-Z0-9_-]+$/.test(id), "Unsafe anchor " + id);
    assert(!ids.has(id) && !guideIds.has(id), "Duplicate destination " + id);
    ids.add(id);
    return id;
  }
  const search = metadata.map(page => {
    register(page.id);
    if (page.id === directory.id) {
      page.headings.push({ id: register(memberId(page.id, "jump")), title: "Jump to an API" });
    }
    return { ...section(page), category: "" };
  });
  const sources = new Map<string, number>();
  function checkSource(value: string) {
    const [file, anchor] = value.split("#");
    assert(/^[\w./-]+$/.test(file) && !file.startsWith("/") && !file.split("/").includes(".."), "Invalid path " + value);
    if (!sources.has(file)) {
      const text = readFileSync(resolve(root, file), "utf8").trimEnd();
      sources.set(file, text.split("\n").length);
    }
    if (anchor) {
      const line = /^L(\d+)(?:-L(\d+))?$/.exec(anchor);
      assert(line && +line[1] > 0 && +line[1] <= +(line[2] ?? line[1]) && +(line[2] ?? line[1]) <= sources.get(file)!,
        "Invalid source location " + value);
    }
  }
  const links: [string, string][] = [];
  function check(id: string, entry: ApiEntry | ApiPage) {
    assert(entry.summary?.trim(), "Missing description for " + id);
    assert(entry.source, "Missing source for " + id);
    checkSource(entry.source);
    for (const link of (entry.links ?? []) as Link[]) {
      assert(link.title.trim(), "Untitled link from " + id);
      if ("source" in link) checkSource(link.source);
      else if ("url" in link) assert.equal(new URL(link.url).protocol, "https:");
      else links.push([id, link.id]);
    }
    for (const example of entry.examples ?? []) {
      assert(example.code.trim(), "Empty example on " + id);
      if (example.source) checkSource(example.source);
    }
  }
  const pages = input.map(page => ({ ...page })).toSorted((a, b) => {
    const order = (page: ApiPage) => groups.findIndex(g => g.group === page.group);
    return order(a) - order(b) || compare(a.path, b.path);
  });
  const style = pages.find(p => pageId(p.path) === stylePage);
  assert(style, "No shared Style page");
  const styleFields = list(style);
  const aliases = new Map<string, string[]>();
  const canonical = new Map(records.filter(r => r.id !== r.canonical).map(r => [r.id, r.canonical]));
  const declarations = new Map(records.map(record => [record.id, record]));
  const stats = groups.map(({ group }) => ({ group, pages: 0, entries: 0, members: 0, examples: 0 }));
  for (const page of pages) {
    const family = groupFor(page.group);
    assert(page.path.startsWith(family.path + "/") && /^api(?:\/[a-z0-9-]+)+$/.test(page.path), page.path);
    const id = register(pageId(page.path));
    assert(page.title.trim(), "Empty title for " + id);
    check(id, page);
    const counts = stats.find(s => s.group === page.group)!;
    counts.pages++;
    counts.examples += page.examples?.length ?? 0;
    const headings: Page["headings"] = [];
    const meta = { id, title: page.title, path: page.path, description: prose(page.summary), group: page.group, headings };
    metadata.push(meta);
    const terms = [...(page.terms ?? []), ...(page.context ?? [])];
    if (page.provider) {
      const { name, source, exports } = page.provider;
      if (source) checkSource(source);
      terms.push(name);
      for (const link of exports) {
        const declaration = declarations.get(link.id);
        assert(declaration?.name === page.title && declaration.specifier === link.title,
          "Wrong package export for " + id + " → " + link.id);
        links.push([id, link.id]);
      }
    }
    if (page.group === "Packages") terms.push(page.title.replace(/^@foreign-views\//, "").replaceAll("/", " "));
    search.push({ ...section(meta), terms: distinct(terms) });
    if (id === libraryPage) {
      headings.push({ id: register(memberId(id, "walkthrough")), title: "Try the sidebar" },
        { id: register(memberId(id, "library-source")), title: "Run Library" });
      for (const renderer of ["appkit", "react", "solid"]) {
        register(memberId(id, "sidebar-" + renderer));
      }
    }
    if (page.examples?.length) headings.push({ id: register(memberId(id, "examples")), title: "Example" + (page.examples.length > 1 ? "s" : "") });
    function entry(record: ApiEntry, parent: string, scope: string) {
      assert(record.key && record.name.trim() && !record.key.includes("--"), "Missing or ambiguous member in " + parent);
      const key = register(memberId(parent, record.key));
      check(key, record);
      if (parent === id && page.group === "Packages") {
        assert(record.examples?.length || record.links?.length, "Missing example or consumer for " + key);
        if (record.role === "Function") assert(record.examples?.length, "Missing function example for " + key);
      }
      if (parent === id) counts.entries++; else counts.members++;
      counts.examples += record.examples?.length ?? 0;
      const name = record.name;
      const qualified = scope + "." + name;
      const terms = distinct([qualified, ...(record.terms ?? [])]);
      search.push({
        id: key, title: name, category: scope, canonical: canonical.get(key),
        terms: terms.filter(term => term !== name),
        content: prose(record.summary),
      });
      for (const child of record.members ?? []) entry(child, key, parent === id ? name : qualified);
    }
    for (const block of page.sections) {
      assert(block.key && block.title && block.entries.length, "Empty section in " + id);
      const anchor = register(memberId(id, sectionKey(block.key)));
      headings.push({ id: anchor, title: block.title });
      for (const record of block.entries) entry(record, id, page.title);
    }
    if (page.group === "Components" && id !== stylePage) {
      const keys = new Set(list(page).map(e => e.key));
      const supported = sharedStyles[page.title];
      const shared = styleFields.filter(e => !keys.has(e.key) && (!supported || supported.includes(e.key)))
        .map(e => ({ id: memberId(stylePage, e.key), name: e.name }));
      if (shared.length) {
        page.shared = shared;
        headings.push({ id: register(memberId(id, "shared-style")), title: "Shared styles" });
        for (const field of shared) {
          if (!aliases.has(field.id)) aliases.set(field.id, []);
          aliases.get(field.id)!.push(page.title + "." + field.name);
        }
      }
    }
    if (page.links?.length) headings.push({ id: register(memberId(id, "related")), title: "Related resources" });
  }
  for (const { id, group } of groups) {
    const family = metadata.find(page => page.id === id)!;
    const topics = topicsFor(group, metadata.filter(page => page.group === group));
    family.headings = topics.map(topic => ({ id: register(memberId(id, topic.id)), title: topic.title }));
  }
  for (const item of search) if (aliases.has(item.id)) item.aliases = aliases.get(item.id);
  for (const [from, to] of links) assert(ids.has(to) || guideIds.has(to), "Unknown link " + from + " → " + to);
  for (const r of records) assert(ids.has(r.id) && ids.has(r.canonical) && r.reviewed, "Unresolved export " + r.id);
  for (const { pages, group } of stats) assert(pages > 0, "No pages for " + group);
  const byPackage = [...new Set(records.map(r => r.specifier))].sort().map(specifier => {
    const surface = records.filter(r => r.specifier === specifier);
    return {
      specifier, imports: surface.length, reviewed: surface.filter(r => r.reviewed).length,
      missing: surface.filter(r => !r.reviewed || !ids.has(r.id)).map(r => r.id),
    };
  });
  const summary = {
    typescript: ts.version, swift: { compiler, macOS, sourceHash },
    families: stats, checkedFiles: sources.size, destinations: ids.size,
    importPaths: new Set(records.map(r => r.specifier)).size,
    exports: {
      values: records.filter(r => r.kind === "value").length,
      types: records.filter(r => r.kind === "type").length,
      facades: records.filter(r => r.kind === "export=").length,
      classifications: Object.fromEntries(["local", "re-export", "upstream", "facade", "internal"].map(key =>
        [key, records.filter(r => r.classification === key).length])),
    },
  };
  return { pages, metadata, ids: [...ids], search, coverage: { summary, byPackage, records } };
}
