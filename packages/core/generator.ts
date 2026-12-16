import { defineNativeView, type EventType, type NativeDefinition, type PropType } from "./modules";
import { createHash } from "node:crypto";

export interface Extension extends NativeDefinition {
  kind: "appkit" | "controller" | "swiftui";
  type: string;
  contract: string;
}
export interface LocalProduct { path: string; product: string }
export interface NativeModule { module: string; sources: string[]; views: Extension[]; packages?: LocalProduct[] }

const types = { string: "String", number: "Double", integer: "Int", boolean: "Bool", void: "Void" };
function swiftType(t: PropType | EventType, prefix: string) {
  const base = t.replace("?", "").replace("[]", "");
  const name = Object.hasOwn(types, base) ? types[base as keyof typeof types] : prefix + base;
  return (t.includes("[]") ? "[" + name + "]" : name) + (t.endsWith("?") ? "?" : "");
}
const reserved = new Set(["ForeignViewsModules", "ForeignViewsNative", "SwiftUI", "AppKit", "Swift", "Foundation",
  "NativeContext","NativeBindingUpdate","Binding","NativeRegistrar","NativeChildren","NativeComponent","NativeControllerComponent","NativeSwiftComponent","ForeignViewsBindings",
  "NativeRecord","NativeFieldValue","NativeBudget","Codable","Sendable","Equatable","Encodable","Decodable",
  "String","Int","Double","Bool","Optional","Decoder","NativeCall","NativeModuleError","View","AnyView","ModuleView","NativeSlots","SlottedView","NativeProps","NativeDefinition","Any","Type","Self","Protocol"]);

function object(raw: unknown, name: string): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Expected an object for " + name);
  return raw as Record<string, unknown>;
}
function keys(raw: Record<string, unknown>, permitted: string[]) {
  for (const key of Object.keys(raw)) if (!permitted.includes(key)) throw Error("Unexpected key " + key);
}
function identifier(raw: unknown) {
  if (typeof raw !== "string" || !/^[A-Z][a-zA-Z0-9_]{0,63}$/.test(raw) || reserved.has(raw))
    throw Error("Expected a unique Swift type or module identifier starting with an uppercase letter");
  return raw;
}
function dictionary<T extends string>(raw: unknown) {
  const sorted = Object.entries(object(raw, "properties or events")).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  for (const [name, value] of sorted) {
    if (typeof value !== "string" || name.length > 100 || ["self","Self","Type","Protocol"].includes(name))
      throw Error("Invalid field " + name);
  }
  return Object.fromEntries(sorted) as Record<string, T>;
}

/** Reject code-like identifiers before generating either Swift or TypeScript.
 * Module sources and any local library products are explicit build inputs. */
export function parseModule(raw: unknown): NativeModule {
  const m = object(raw, "native module");
  keys(m, ["module","sources","views","packages"]);
  const module = identifier(m.module);
  if (!Array.isArray(m.sources) || !m.sources.length || m.sources.some(s => typeof s !== "string" ||
    !/^[a-zA-Z][a-zA-Z0-9_+-]{0,119}\.swift$/.test(s) || /^(package|main|bindings)\.swift$/i.test(s)) ||
    new Set(m.sources.map(s => s.toLowerCase())).size !== m.sources.length)
    throw Error("List distinct Swift source filenames inside " + module);
  let packages: LocalProduct[] | undefined;
  if (m.packages !== undefined) {
    if (!Array.isArray(m.packages) || !m.packages.length || m.packages.length > 128)
      throw Error("List 1–128 local Swift package products");
    const seen = new Set<string>();
    packages = m.packages.map(raw => {
      const item = object(raw, "local product");
      keys(item, ["path","product"]);
      const { path, product } = item;
      if (typeof path !== "string" || !path.trim() || path.length > 4096 || /^[\/~]|[\\:\x00-\x1f\x7f]/.test(path))
        throw Error("Expected a relative path to a trusted local Swift package");
      if (typeof product !== "string" || !/^[a-zA-Z_][a-zA-Z0-9._+-]{0,127}$/.test(product) ||
          product === "ForeignViewsNative" || product === "ForeignViewsModules")
        throw Error("Invalid Swift library product");
      const key = path + "\0" + product;
      if (seen.has(key)) throw Error("Duplicate local product " + product);
      seen.add(key);
      return { path, product };
    });
  }
  if (!Array.isArray(m.views) || !m.views.length) throw Error("Expected views in " + module);
  const views = m.views.map((item): Extension => {
    const v = object(item, "view");
    keys(v, ["type","kind","name","props","events","children","binary","slots","commands","bindings","records"]);
    const type = identifier(v.type);
    if (v.kind !== "appkit" && v.kind !== "controller" && v.kind !== "swiftui")
      throw Error("Expected appkit, controller or swiftui for " + type);
    if (v.kind === "controller" && v.children) throw Error("A controller owns its native content and cannot take children");
    if ((v.children !== undefined && typeof v.children !== "boolean") ||
        (v.binary !== undefined && typeof v.binary !== "boolean") || (v.kind === "swiftui" && v.binary))
      throw Error("Invalid child or binary options for " + type);
    if (v.bindings !== undefined && v.kind !== "swiftui")
      throw Error("Bindings require a SwiftUI view");
    if (v.commands !== undefined && v.kind === "swiftui")
      throw Error("Commands require a retained AppKit component");
    if (v.slots !== undefined && (v.kind !== "swiftui" || !Array.isArray(v.slots) || v.children !== undefined))
      throw Error("Use either slots or children on a SwiftUI container");
    if (typeof v.name !== "string" || v.name.startsWith("appkit.") || v.name.startsWith("foreign.")) throw Error("Choose an app-specific versioned name");
    const spec = defineNativeView({ name: v.name, props: dictionary<PropType>(v.props),
      events: dictionary<EventType>(v.events), children: v.slots !== undefined || v.children === true, binary: v.binary === true,
      ...(v.records !== undefined && { records: Object.fromEntries(
        Object.entries(object(v.records, "records")).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
          .map(([name, fields]) => [name, dictionary<PropType>(fields)])) }),
      ...(v.slots !== undefined && { slots: v.slots as string[] }),
      ...(v.bindings !== undefined && { bindings: dictionary<string>(v.bindings) }),
      ...(v.commands !== undefined && { commands: dictionary<EventType>(v.commands) }) });
    const contract = createHash("sha256").update(JSON.stringify([v.kind, spec])).digest("hex").slice(0,32);
    return { type, kind: v.kind, ...spec, contract };
  });
  return { module, sources: m.sources, views, ...(packages && { packages }) };
}

export function checkNames(modules: NativeModule[]) {
  const types = new Set<string>(), components = new Set<string>(), targets = new Set<string>();
  function unique(used: Set<string>, id: string) {
    if (used.has(id)) throw Error("Duplicate native module or component " + id);
    used.add(id);
  }
  for (const m of modules) {
    unique(targets, m.module.toLowerCase());
    for (const v of m.views) {
      unique(components, v.name);
      for (const suffix of ["","View","Props","Options","Events","Factory","Slots","Command","Bindings",
        ...Object.keys(v.records ?? {})]) unique(types, v.type + suffix);
    }
  }
}

export const header = "// Generated by bun run modules. Edit module.json and regenerate.";
export function generateTypeScript(modules: NativeModule[]) {
  checkNames(modules);
  const views = modules.flatMap(m => m.views);
  const extra = (views.some(v => v.slots) ? "SlottedView, type NativeSlots, " : "") +
    (views.some(v => v.records) ? "type NativeRecord, " : "");
  const lines = [header, 'import { defineNativeView, ModuleView, ' + extra + 'type NativeProps, type View } from "@foreign-views/core";'];
  for (const { type, kind, ...spec } of views) {
    lines.push("", "export const " + type + " = defineNativeView(" + JSON.stringify(spec, null, 2) + ");",
      ...Object.keys(spec.records ?? {}).map(name => "export type " + type + name +
        " = NativeRecord<typeof " + type + ", " + JSON.stringify(name) + ">;"),
      "export type " + type + "Props = NativeProps<typeof " + type + ">;",
      ...(spec.slots ? ["export type " + type + "Slots = NativeSlots<typeof " + type + ", View>;"] : []),
      "export class " + type + "View extends " + (spec.slots ? "SlottedView" : "ModuleView") + "<typeof " + type + "> {",
      "  constructor(props: " + type + "Props" + (spec.slots ? ", slots: " + type + "Slots" :
        spec.children ? ", children: readonly View[] = []" : "") + ") {",
      "    super(" + type + ", props" + (spec.slots ? ", slots" : spec.children ? ", children" : "") + ");", "  }", "}");
  }
  lines.push("", "export const requiredViews = [" + views.map(v => v.type).join(", ") + "] as const;");
  return lines.join("\n") + "\n";
}

export function generateSwift(m: NativeModule) {
  checkNames([m]);
  const lines = [header, "import ForeignViewsModules", "import SwiftUI"];
  for (const { type, kind, children, slots, props, events, commands, bindings, records } of m.views) {
    const swift = (t: PropType | EventType) => swiftType(t, type);
    function validator(fields: Readonly<Record<string, PropType>>, record: boolean) {
      lines.push("    func validateNative(_ budget: inout NativeBudget) throws {");
      if (record) lines.push("        try budget.take()");
      for (const key of Object.keys(fields)) lines.push("        try self.`" + key + "`.validateNative(&budget)");
      lines.push("    }");
    }
    for (const [name, fields] of Object.entries(records ?? {})) {
      lines.push("", "struct " + type + name + ": Codable, Sendable, Equatable, NativeFieldValue {");
      for (const [key, value] of Object.entries(fields))
        lines.push("    " + (value.endsWith("?") ? "var" : "let") + " `" + key + "`: " + swift(value));
      validator(fields, true);
      lines.push("}");
    }
    const validate = Object.values(props).some(value => /^[A-Z]|\[\]|^integer/.test(value));
    lines.push("", "struct " + type + "Options: Decodable, Sendable" + (validate ? ", NativeFieldValue" : "") + " {");
    for (const [key, value] of Object.entries(props)) lines.push("    let `" + key + "`: " + swift(value));
    if (bindings) lines.push("    let editSequences: [String: Int]?");
    if (validate) validator(props, false);
    lines.push("}", "", "@MainActor struct " + type + "Events {", "    let context: NativeContext");
    for (const [key,value] of Object.entries(events)) {
      // Only the generated Binding can produce a revisioned edit.
      if (bindings && Object.values(bindings).includes(key)) continue;
      const input = value === "void" ? "" : "_ value: " + swift(value);
      // A module that declares an integer revision can tag events with the
      // snapshot it read. The worker drops events from an obsolete snapshot.
      const versioned = props.revision === "integer";
      const revision = versioned ? (input ? ", " : "") + "revision: Int = 0" : "";
      const argument = value === "void" ? versioned ? ", Optional<Int>.none" : "" : ", value";
      lines.push("    func " + key + "(" + input + revision + ") { context.emit(" + JSON.stringify(key) +
        argument + (versioned ? ", revision: revision" : "") + ") }");
    }
    lines.push("}");
    if (commands) {
      lines.push("", "enum " + type + "Command: Decodable, Sendable {");
      for (const [name,value] of Object.entries(commands)) {
        lines.push("    case `" + name + "`" + (value === "void" ? "" : "(" + swift(value) + ")"));
      }
      lines.push("    init(from decoder: Decoder) throws {", "        let call = try NativeCall(decoder)",
        "        switch call.name {");
      for (const [name,value] of Object.entries(commands)) {
        lines.push("        case " + JSON.stringify(name) + ":");
        if (value === "void") lines.push("            try call.noValue()");
        lines.push("            self = .`" + name + "`" +
          (value === "void" ? "" : "(try call.value(" + swift(value) + ".self))"));
      }
      lines.push("        default: throw NativeModuleError.invalidCommand", "        }", "    }", "}");
    }
    if (slots) {
      lines.push("", "@MainActor struct " + type + "Slots {");
      for (const name of slots) lines.push("    let `" + name + "`: AnyView");
      lines.push("    init(_ children: NativeChildren) {");
      slots.forEach((name, index) => lines.push("        self.`" + name + "` = children.content(at: " + index + ")"));
      lines.push("    }", "}");
    }
    if (bindings) {
      lines.push("", "@MainActor struct " + type + "Bindings {");
      for (const key of Object.keys(bindings)) lines.push("    let `" + key + "`: Binding<" + swift(props[key]) + ">");
      lines.push("    init(_ context: NativeContext, _ options: " + type + "Options) {");
      for (const key of Object.keys(bindings))
        lines.push("        self.`" + key + "` = context.binding(" + JSON.stringify(key) + ", fallback: options.`" + key + "`)");
      lines.push("    }", "}");
    }
    if (kind === "swiftui") lines.push("", "@MainActor private enum " + type + "Factory: NativeSwiftComponent {",
      "    static let acceptsChildren = " + !!children,
      ...(slots ? ["    static let slotNames = " + JSON.stringify(slots)] : []),
      ...(bindings ? ["    static func bindings(_ options: " + type + "Options) -> [NativeBindingUpdate] {", "        [",
        ...Object.entries(bindings).map(([key, event]) =>
          "            NativeBindingUpdate(" + JSON.stringify(key) + ", options.`" + key + "`, event: " +
          JSON.stringify(event) + ", revision: options.editSequences?[" + JSON.stringify(key) + "]),"),
        "        ]", "    }"] : []),
      "    static func body(_ options: " + type + "Options, context: NativeContext, children: NativeChildren) -> some View {",
      "        " + type + "(options: options, events: " + type + "Events(context: context)" +
        (bindings ? ", bindings: " + type + "Bindings(context, options)" : "") +
        (slots ? ", slots: " + type + "Slots(children)" : children ? ", children: children" : "") + ")",
      "    }", "}");
  }
  lines.push("", "@MainActor public enum ForeignViewsBindings {", "    public static func install(in registry: any NativeRegistrar) throws {");
  for (const {name, type, kind, contract, children, commands} of m.views) {
    const fn = kind === "swiftui" ? "registerSwiftUI" : kind === "controller" ? "registerController" : "register";
    if (kind !== "swiftui") lines.push("        let _: " + type + "Options.Type = " + type + ".Options.self");
    if (commands) lines.push("        let _: " + type + "Command.Type = " + type + ".Command.self");
    lines.push("        try registry." + fn + "(" + JSON.stringify(name) + ", " + type + (kind === "swiftui" ? "Factory" : "") +
      ".self, contract: " + JSON.stringify(contract) + (kind === "appkit" ? ", acceptsChildren: " + !!children : "") + ")");
  }
  lines.push("    }", "}");
  return lines.join("\n") + "\n";
}
