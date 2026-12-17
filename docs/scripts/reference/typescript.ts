import ts from "typescript";
import { pageId, type ApiEntry, type ApiPage, type Link } from "../../src/reference/model";
import { noteKey, notes } from "./notes";
import { exampleLink, guideLink } from "./related";
import { renderType } from "./ts-signatures";
import { canonical, compare, readExports, type Binding } from "./ts-source";

// The introductions explain when to use an import. Export names,
// members, signatures and package paths come from the checkout.
const about = (summary: string, ...links: Link[]) => ({ summary, links });
const introductions: Record<string, ReturnType<typeof about>> = {
  appkit: about("Set up an `NSWindow` in TypeScript. Add controls, tables, sidebars and menus, then update them in place.",
    guideLink("appkit"), exampleLink("logbook"), { id: "api-packages-appkit--NSWindow", title: "NSWindow" }),
  "appkit/dev": about("Rebuild a TypeScript view after a source edit while the development window stays open.",
    guideLink("refresh"), exampleLink("logbook")),
  "appkit/embedded": about("Create a retained TypeScript view for a Swift-owned panel. Handle input changes and release resources on disposal.",
    guideLink("embedded"), exampleLink("swatchbook")),
  "appkit/react": about("Compose a React window with AppKit split panes, a native sidebar and a toolbar. Add controls from `@foreign-views/swiftui/react` inside the panes.",
    guideLink("windows"), guideLink("react"), exampleLink("mail")),
  "appkit/solid": about("Compose an AppKit window in Solid JSX. Keep the sidebar selection and toolbar actions in sync with the active pane using signals.",
    guideLink("windows"), guideLink("solid")),
  "appkit/testing": about("Mount a TypeScript view in memory, dispatch input and inspect the resulting update packets.",
    guideLink("testing")),
  core: about("Share window options, native contracts and bindings across renderers. The tree, packet and runtime APIs support custom integrations.",
    guideLink("architecture"), guideLink("testing")),
  "core/tags": about("Look up the string a built-in component sends to the host. Import individual tags so release builds can identify the native features you use.",
    guideLink("architecture"), { title: "Components", id: "api-components" }),
  "core/describe": about("Read the same component descriptions used by the lookup command, including prop types, handlers, native encodings and JSX examples.",
    guideLink("controls"), { title: "bun run describe", id: "api-cli-checkout--describe" }),
  "core/embedded": about("Connect a renderer to a Swift-owned panel. Registration supplies typed input and a channel for replies to Swift.",
    guideLink("embedded"), exampleLink("swatchbook")),
  "core/generator": about("Validate native module manifests and produce matching TypeScript and Swift bindings before building the host.",
    guideLink("native-modules")),
  "core/inspect/client": about("Find development windows and query their views, input events and commits over the local Inspector connection.",
    guideLink("inspector"), exampleLink("inspector")),
  "core/source-plugin": about("Add opt-in source coordinates to native JSX before the development compiler transforms it.",
    guideLink("inspector")),
  "core/testing": about("Drive renderers with reproducible input and time, then inspect the native tree and packet stream without opening a window.",
    guideLink("testing")),
  "core/watch": about("Track the files a development compiler actually reads and rebuild the view when those files change.",
    guideLink("refresh")),
  metal: about("Create and control a Metal surface from plain TypeScript. Pass a shader, buffers and event handlers through the shared Metal props.",
    guideLink("metalview"), exampleLink("scope")),
  "metal/react": about("Render a Metal shader in React with `MetalView`. Import `MetalProps` from `@foreign-views/metal` to type its inputs.",
    guideLink("metalview"), guideLink("react"), exampleLink("scope")),
  "metal/solid": about("Render a Metal shader in Solid with `MetalView`. Pass signal values through JSX props to update its uniforms.",
    guideLink("metalview"), guideLink("solid")),
  react: about("Render React elements in a macOS window. Import JSX components from the SwiftUI, AppKit and Metal packages using their `/react` paths.",
    guideLink("react"), exampleLink("pulse")),
  "react/embedded": about("Connect a React component to a Swift-owned panel. Swift supplies input and receives messages from React.",
    guideLink("embedded"), exampleLink("swatchbook")),
  "react/testing": about("Mount React elements in memory and flush React work between simulated clock callbacks.",
    guideLink("testing")),
  solid: about("Render a Solid view factory in a macOS window. Import JSX components from the SwiftUI, AppKit and Metal packages using their `/solid` paths.",
    guideLink("solid"), exampleLink("pulse-solid")),
  "solid/client": about("Share one Solid client runtime across the compiler, renderer and refresh session when running under Bun.",
    guideLink("solid")),
  "solid/compiler": about("Transform Solid JSX for the native renderer, compile a development entry or bundle a release script.",
    guideLink("solid"), exampleLink("pulse-solid")),
  "solid/dev": about("Run a Solid entry once or keep a development window mounted while editing source files.",
    guideLink("refresh"), exampleLink("pulse-solid")),
  "solid/embedded": about("Register a reactive view factory inside a Swift-owned panel and send messages back to the host.",
    guideLink("embedded"), exampleLink("swatchbook")),
  "solid/jsx-runtime": about("Resolve the JSX types TypeScript uses for native Solid children. The universal compiler generates the runtime calls.",
    guideLink("solid")),
  "solid/jsx-dev-runtime": about("Resolve the development JSX entry point. It shares its namespace with the normal Solid JSX runtime.",
    guideLink("solid")),
  "solid/testing": about("Exercise a Solid view factory with test input, simulated time and a native packet sink.",
    guideLink("testing")),
  swiftui: about("Construct SwiftUI views in plain TypeScript. Compose stacks, text and controls, then apply modifiers in order.",
    guideLink("appkit"), guideLink("hybrid")),
  "swiftui/react": about("Build React views with SwiftUI stacks, controls, gradients and `WebView`. Use `List` to render visible rows from an array.",
    guideLink("react"), guideLink("lists"), exampleLink("pulse")),
  "swiftui/solid": about("Build reactive SwiftUI layouts, controls, gradients and `WebView` in Solid JSX. Use `List` with item and index accessors for keyed rows.",
    guideLink("solid"), guideLink("lists"), exampleLink("pulse-solid")),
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
    const reviewKey = noteKey(primary);
    const note = notes[reviewKey];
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
    const intro = introductions[key];
    if (!intro) throw Error("Missing package introduction " + specifier);
    if (!entries.get(endpoint)!.length) throw Error("No exports found for " + specifier);
    const related = endpoints.filter(e => {
      const other = e.specifier.slice("@foreign-views/".length);
      if (key === e.renderer || other === endpoint.renderer) return true;
      return e.name === endpoint.name && e !== endpoint && (key === endpoint.name || other === endpoint.name);
    });
    return {
      path, title: specifier, source: file, group: "Packages", summary: intro.summary,
      terms: [specifier, key], context: endpoint.renderer ? [endpoint.renderer === "react" ? "React" : "Solid", "JSX"] : ["TypeScript"],
      links: [...intro.links, ...related.map(e => ({ id: pageId(e.path), title: e.specifier }))],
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
