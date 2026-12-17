import ts from "typescript";
import { pageId, type ApiEntry, type ApiPage, type Link } from "../../src/reference/model";
import { lookup, noteKey, notes } from "./notes";
import { renderType } from "./ts-signatures";
import { canonical, compare, readExports, type Binding } from "./ts-source";

// The introductions explain when to use an import. Export names,
// members, signatures and package paths come from the checkout.
const introductions: Record<string, string> = {
  appkit: "Build a native window from retained TypeScript objects. Add controls, tables, sidebars and menus, then update them in place.",
  "appkit/dev": "Rebuild a TypeScript view after a source edit while the development window stays open.",
  "appkit/embedded": "Create a retained TypeScript view for a Swift-owned panel. Handle input changes and release resources on disposal.",
  "appkit/testing": "Mount a TypeScript view in memory, dispatch input and inspect the resulting update packets.",
  core: "Share window options, native contracts and bindings across renderers. The tree, packet and runtime APIs support custom integrations.",
  "core/tags": "Look up the string a built-in component sends to the host. Import individual tags so release builds can identify the native features you use.",
  "core/describe": "Read the same component descriptions used by the lookup command, including prop types, handlers, native encodings and JSX examples.",
  "core/embedded": "Connect a renderer to a Swift-owned panel. Registration supplies typed input and a channel for replies to Swift.",
  "core/generator": "Validate native module manifests and produce matching TypeScript and Swift bindings before building the host.",
  "core/inspect/client": "Find development windows and query their views, input events and commits over the local Inspector connection.",
  "core/source-plugin": "Add opt-in source coordinates to native JSX before the development compiler transforms it.",
  "core/testing": "Drive renderers with reproducible input and time, then inspect the native tree and packet stream without opening a window.",
  "core/watch": "Track the files a development compiler actually reads and rebuild the view when those files change.",
  metal: "Create and control a Metal surface from plain TypeScript. Pass a shader, buffers and event handlers through the shared Metal props.",
  react: "Render React elements in a macOS window. Use native JSX controls, windowed lists and adapters for app-owned Swift views.",
  "react/embedded": "Connect a React component to a Swift-owned panel. Swift supplies input and receives messages from React.",
  "react/testing": "Mount React elements in memory and flush React work between simulated clock callbacks.",
  solid: "Render native JSX from a Solid view factory. Use signals, windowed lists and adapters for custom native views.",
  "solid/client": "Share one Solid client runtime across the compiler, renderer and refresh session when running under Bun.",
  "solid/compiler": "Transform Solid JSX for the native renderer, compile a development entry or bundle a release script.",
  "solid/dev": "Run a Solid entry once or keep a development window mounted while editing source files.",
  "solid/embedded": "Register a reactive view factory inside a Swift-owned panel and send messages back to the host.",
  "solid/jsx-runtime": "Resolve the JSX types TypeScript uses for native Solid children. The universal compiler generates the runtime calls.",
  "solid/jsx-dev-runtime": "Resolve the development JSX entry point. It shares its namespace with the normal Solid JSX runtime.",
  "solid/testing": "Exercise a Solid view factory with test input, simulated time and a native packet sink.",
  swiftui: "Construct SwiftUI views in plain TypeScript. Compose stacks, text and controls, then apply modifiers in order.",
};

export interface TypeScriptRecord {
  id: string;
  name: string;
  specifier: string;
  kind: Binding["kind"];
  classification: "local" | "re-export" | "internal" | "facade" | "upstream";
  canonical: string;
  source: string;
  reviewKey: string;
  reviewed: boolean;
}

function importText({ name, endpoint, kind }: Binding) {
  const from = JSON.stringify(endpoint.specifier);
  if (kind === "export=") return "import " + name + " = require(" + from + ");";
  return "import " + (kind === "type" ? "type " : "") + "{ " + name + " } from " + from + ";";
}

function classification(item: Binding, primary: Binding): TypeScriptRecord["classification"] {
  if (item !== primary) return "re-export";
  if (item.external) return "upstream";
  if (item.kind === "export=") return "facade";
  if (ts.getJSDocTags(item.declaration).some(t => t.tagName.text === "internal")) return "internal";
  return "local";
}

function sections(entries: ApiEntry[]) {
  const groups = [
    ["values", "Values and functions"], ["types", "Types and interfaces"],
    ["imports", "Re-exports"], ["internal", "Renderer internals"],
  ];
  return groups.flatMap(([key, title]) => {
    const group = entries.filter(e => {
      const section = e.role === "Re-export" || e.role === "Type re-export" ? "imports" :
        e.role === "Internal" ? "internal" : ["Type","Type only","Interface","Namespace"].includes(e.role ?? "") ? "types" : "values";
      return key === section;
    }).sort((a,b) => compare(a.name.toLowerCase(),b.name.toLowerCase()) || compare(a.name,b.name));
    return group.length ? [{ key, title, entries: group }] : [];
  });
}

export function typescriptReference(readFile?: ts.CompilerHost["readFile"]) {
  const { checker, endpoints, groups } = readExports(readFile);
  const exported = new Set(groups.keys());
  const entries = new Map(endpoints.map(e => [e, [] as ApiEntry[]]));
  const records: TypeScriptRecord[] = [];
  for (const group of groups.values()) {
    const primary = canonical(group);
    const source = primary.source.split("#")[0];
    const owner = primary.endpoint.name;
    const reviewKey = noteKey(owner, primary.name, source);
    const note = lookup(owner, primary.name, source);
    const surface = renderType(checker, primary, exported);
    const reviewed = !!note?.summary.trim() && !!(note.links?.length || note.examples?.length);
    for (const item of group) {
      const { id, source, endpoint, name, kind } = item;
      const specifier = endpoint.specifier;
      const category = classification(item, primary);
      records.push({ id, source, specifier, name, kind, classification: category, canonical: primary.id, reviewKey, reviewed });
      const alias = category === "re-export";
      const links: Link[] = alias ? [{ id: primary.id, title: primary.endpoint.specifier + " · " + primary.name }] :
        [...note?.links ?? []];
      const role = alias ? kind === "type" ? "Type re-export" : "Re-export" :
        category === "internal" ? "Internal" : surface.role;
      const terms = new Set([specifier, specifier + "." + name, ...surface.terms, ...note?.terms ?? []]);
      if (alias && name !== primary.name) terms.add(primary.name);
      if (item.external) terms.add(item.symbol.name);
      const summary = note?.summary ?? ts.displayPartsToString(primary.symbol.getDocumentationComment(checker));
      const entry: ApiEntry = {
        key: name, name, role, summary, source,
        signature: alias ? "export " + (kind === "type" ? "type " : "") + "{ " + primary.name +
          (primary.name === name ? "" : " as " + name) + ' } from "' + primary.endpoint.specifier + '";' : surface.signature,
        imports: [importText(item)], terms: [...terms],
        members: alias ? undefined : surface.members, examples: alias ? undefined : note?.examples,
        details: alias ? undefined : note?.details, links: links.length ? links : undefined,
      };
      entries.get(endpoint)!.push(entry);
    }
  }
  const pages = endpoints.map((endpoint): ApiPage => {
    const { path, specifier, file } = endpoint;
    const key = specifier.slice("@foreign-views/".length);
    const summary = introductions[key];
    if (!entries.get(endpoint)!.length) throw Error("No exports found for " + specifier);
    const related = endpoints.filter(e => e.name === endpoint.name && e !== endpoint &&
      (key === endpoint.name || e.specifier === "@foreign-views/" + endpoint.name));
    return {
      path, title: specifier, source: file, group: "Packages", summary,
      terms: [specifier, key], context: ["TypeScript"],
      links: related.map(e => ({ id: pageId(e.path), title: e.specifier })),
      sections: sections(entries.get(endpoint)!),
    };
  });
  return { pages, records: records.sort((a,b) => compare(a.id,b.id)) };
}

export function checkTypeScriptCoverage(records: TypeScriptRecord[]) {
  const errors: string[] = [];
  const ids = new Set<string>(), owners = new Map<string, string>();
  for (const r of records) {
    if (ids.has(r.id)) errors.push("Duplicate export " + r.id);
    ids.add(r.id);
    if (!r.reviewed) errors.push("Missing note or consumer for " + r.reviewKey + " at " + r.specifier + "#" + r.name);
    if (r.id === r.canonical) {
      if (owners.has(r.reviewKey)) errors.push("Ambiguous note " + r.reviewKey + " for " + owners.get(r.reviewKey) + " and " + r.id);
      owners.set(r.reviewKey,r.id);
    }
    if (!introductions[r.specifier.slice("@foreign-views/".length)]) errors.push("Missing package introduction " + r.specifier);
  }
  for (const r of records) if (!ids.has(r.canonical)) errors.push("Missing canonical export " + r.canonical);
  for (const key of Object.keys(notes)) if (!owners.has(key)) errors.push("Unexpected note " + key);
  if (errors.length) throw Error([...new Set(errors)].join("\n"));
}

export async function typescriptPages(): Promise<ApiPage[]> {
  const { pages, records } = typescriptReference();
  checkTypeScriptCoverage(records);
  return pages;
}
