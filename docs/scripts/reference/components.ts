import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";
import { components, style } from "../../../packages/core/src/component-data.generated";
import { componentNames, describeComponent, toolkitFor, type ComponentName, type Property } from "../../../packages/core/src/describe";
import { nativeSources } from "../../../packages/core/src/native-paths";
import { memberId, pageId, type ApiEntry, type ApiPage } from "../../src/reference/model";
import { componentExamples, componentPackage, renderers } from "./component-examples";
import { fields, styleFields } from "./component-fields";
import { notes } from "./component-notes";

type PageName = ComponentName | "Style";
const pathFor = (name: PageName) => "api/components/" +
  name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase();
const source = "packages/core/src/components.ts";
const toolkitLabels = { appkit: "AppKit", swiftui: "SwiftUI", metal: "Metal", core: "Core" } as const;

// The window controllers consume declarations instead of applying the SwiftUI
// Style modifier. Keep their inherited links aligned with WindowNavigation,
// WindowToolbar and WindowSidebar in ForeignViewsNative.
export const sharedStyles: Record<string, readonly string[]> = {
  // Both hosts support these root settings. In the SwiftUI host, the
  // controller also has a NativeView wrapper with the full Style modifier.
  SplitView: ["menuBar", "width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight",
    "fill", "grow", "hidden", "help", "accessible", "accessibilityHidden"],
  SplitPane: ["width", "minWidth", "maxWidth"],
  Toolbar: ["hidden", "disabled", "bindProps"],
  ToolbarGroup: ["hidden", "disabled", "bindProps", "accessible"],
  Sidebar: ["width", "minWidth", "maxWidth", "disabled", "bindProps"],
  SidebarSection: ["hidden", "disabled", "bindProps", "opacity", "accessible", "help"],
  SidebarItem: ["hidden", "disabled", "bindProps", "opacity", "accessible", "help"],
  SidebarFooter: ["height", "hidden"],
} satisfies Partial<Record<ComponentName, readonly (keyof typeof style)[]>>;

// Keep the generated catalog authoritative for types and requiredness. Read
// locations separately so source line changes never invalidate the SDK data.
async function sourceLines() {
  const file = ts.createSourceFile(source, await readFile(resolve(import.meta.dir, "../../..", source), "utf8"),
    ts.ScriptTarget.Latest, true);
  const lines = new Map<string, string>();
  const record = (key: string, node: ts.Node) => {
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    lines.set(key, source + "#L" + line);
  };
  const declarations = new Map<string, ts.TypeAliasDeclaration | ts.InterfaceDeclaration>();
  for (const node of file.statements) {
    if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) declarations.set(node.name.text, node);
  }
  function collect(owner: string, node: ts.Node) {
    if (ts.isTypeAliasDeclaration(node) || ts.isParenthesizedTypeNode(node)) {
      collect(owner, node.type);
    } else if (ts.isTypeReferenceNode(node)) {
      const name = node.typeName.getText(file);
      if (name === "Style") return;
      const target = name === "Omit" ? node.typeArguments?.[0] : declarations.get(name);
      if (target) collect(owner, target);
    } else if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) {
      for (const part of node.types) collect(owner, part);
    } else if (ts.isTypeLiteralNode(node) || ts.isInterfaceDeclaration(node)) {
      for (const field of node.members) {
        if (!ts.isPropertySignature(field) || field.type?.kind === ts.SyntaxKind.NeverKeyword) continue;
        const key = field.name.getText(file);
        if (owner === "ComponentProps" && field.type) {
          record(key, field.name);
          collect(key, field.type);
        } else record(owner + "." + key, field.name);
      }
    }
  }
  for (const name of ["Style", "ComponentProps"]) {
    const declaration = declarations.get(name);
    if (!declaration) throw Error("Missing declaration for " + name);
    record(name, declaration);
    collect(name, declaration);
  }
  return (key: string) => {
    const location = lines.get(key);
    if (!location) throw Error("Missing source location for " + key);
    return location;
  };
}

// Resolve declaration sites at build time so edits above a Swift implementation
// never leave the link pointing at a neighboring component.
async function nativeLines() {
  const files = new Set(Object.values(notes).map(note => note.native[0]));
  const sources = new Map(await Promise.all([...files].map(async file => {
    const path = nativeSources + "/ForeignViewsNative/" + file + ".swift";
    const text = await readFile(resolve(import.meta.dir, "../../..", path), "utf8");
    return [file, { path, lines: text.split("\n") }] as const;
  })));
  return (name: PageName) => {
    const [file, marker] = notes[name].native;
    const { path, lines } = sources.get(file)!;
    const matches = (line: string) => line.includes(marker);
    const index = lines.findIndex(matches);
    if (index < 0 || index !== lines.findLastIndex(matches))
      throw Error("Expected one native implementation for " + name + " in " + path);
    return path + "#L" + (index + 1);
  };
}

// This runs in the generator as well as tsc. Extra fields from object spreads
// and stale descriptions must fail the build even when Bun strips the types.
export function checkFieldNames(page: PageName, descriptions: Record<string, string>) {
  const catalog = page === "Style" ? style : components[page];
  for (const key of Object.keys(descriptions)) {
    if (!Object.hasOwn(catalog, key)) throw Error("Unknown component field " + page + "." + key);
  }
  for (const key of Object.keys(catalog)) {
    if (!descriptions[key]?.trim()) throw Error("Missing description for " + page + "." + key);
  }
}

const styleGroups: [string, string, (keyof typeof style)[]][] = [
  ["layout", "Size and spacing", ["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight",
    "fill", "grow", "insetX", "top", "bottom", "leading", "trailing"]],
  ["appearance", "Color, material and shape", ["glass", "secondary", "color", "tint", "background",
    "backgroundOpacity", "radius", "border", "material", "tail", "opacity"]],
  ["behavior", "Interaction and accessibility", ["menuBar", "bindProps", "disabled", "hidden", "help", "accessible", "accessibilityHidden"]],
  ["motion", "Transforms and animation", ["offsetX", "offsetY", "scaleEffect", "rotation", "animation", "duration", "bounceAmount", "fade", "transition"]],
];

function sections(name: PageName, location: (key: string) => string): ApiPage["sections"] {
  const descriptions: Record<string, string> = name === "Style" ? styleFields : fields[name];
  checkFieldNames(name, descriptions);
  function entry(key: string, row: Property, callback = false): ApiEntry {
    const exclusive = name === "Text" && (key === "bind" || key === "children");
    const override = name !== "Style" && Object.hasOwn(style, key);
    const role = exclusive ? "One of two" : override ? "Override" :
      (row.required ? "Required" : "Optional") + (callback ? " callback" : "");
    return {
      key, name: key, role, summary: descriptions[key],
      signature: key + (row.required ? "" : "?") + ": " + row.type,
      source: location(name + "." + key), terms: [name + "." + key, ...(row.choices ?? [])],
    };
  }
  if (name === "Style") {
    const grouped = styleGroups.flatMap(([, , keys]) => keys);
    if (grouped.length !== Object.keys(style).length || new Set(grouped).size !== grouped.length)
      throw Error("Group each Style property exactly once");
    return styleGroups.map(([key, title, keys]) => ({
      key, title, entries: keys.map(field => entry(field, style[field])),
    }));
  }

  const { props, handlers } = describeComponent(name);
  const properties = Object.keys(components[name]).filter(key => !Object.hasOwn(handlers, key));
  return [
    { key: "props", title: "Properties", entries: properties.map(key => entry(key, props[key])) },
    { key: "events", title: "Events", entries: Object.entries(handlers).map(([key, row]) => entry(key, row, true)) },
  ].filter(section => section.entries.length);
}

export async function componentPages(): Promise<ApiPage[]> {
  const [location, nativeLocation] = await Promise.all([sourceLines(), nativeLines()]);
  const names: PageName[] = [...componentNames, "Style"];
  return names.map(name => {
    const note = notes[name];
    const toolkit = name === "Style" ? "core" : toolkitFor(name);
    const packages = name === "Style" ? ["core"] : renderers.map(renderer => componentPackage(name, renderer));
    const details = [...note.details];
    if (note.window) {
      const supported = sharedStyles[name];
      if (!supported) throw Error("Missing supported Style fields for " + name);
      if (name === "SplitView") {
        details.push("The linked settings apply to the outer view in both hosts. The SwiftUI host also applies its usual styling to the wrapper. AppKit manages each column separately.");
      } else details.push(supported.includes("bindProps") && !supported.includes("opacity")
        ? "AppKit handles the window layout. Of the shared bindings, only `disabled` affects this declaration."
        : "AppKit controls the window layout. Only the linked subset of shared Style properties applies to this declaration.");
    }
    return {
      path: pathFor(name), group: "Components", title: name, summary: note.summary, details,
      source: location(name), terms: note.terms,
      context: [...renderers, "Bun", "JavaScriptCore", note.window ? "Standalone window" : "Swift panels"],
      imports: packages.map(path => `import${name === "Style" ? " type" : ""} { ${name} } from "@foreign-views/${path}";`),
      provider: {
        name: toolkitLabels[toolkit], source: nativeLocation(name),
        exports: packages.map(path => ({
          title: "@foreign-views/" + path, id: memberId(pageId("api/packages/" + path), name),
        })),
      },
      links: [
        ...note.links,
        ...(name === "Style" ? [] : [{ title: "Shared style properties", id: pageId(pathFor("Style")) }]),
        ...note.related.map(other => ({ title: other, id: pageId(pathFor(other)) })),
      ],
      examples: componentExamples(name),
      sections: sections(name, location),
    };
  });
}
