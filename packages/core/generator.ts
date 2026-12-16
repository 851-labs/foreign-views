import { defineNativeView, type EventType, type NativeDefinition, type PropType } from "./modules";
import { serviceShape, type NativeServiceDefinition } from "./services";
import { scalar, type Records } from "./records";
import { createHash } from "node:crypto";
import { controlBody, controlGuards, parseControl, type AppKitControl } from "./control-generator";
export { controlMember } from "./control-generator";
export type { AppKitControl } from "./control-generator";

export type InitializerArgument = { label: string } &
  ({ value: string } | { binding: string } | { action: string } | { slot: string });
export interface SwiftInitializer {
  type: string;
  arguments: InitializerArgument[];
  minimumMacOS?: string;
}
export interface Extension extends NativeDefinition {
  initializer?: SwiftInitializer;
  control?: AppKitControl;
  kind: "appkit" | "controller" | "swiftui";
  type: string;
  contract: string;
}
export interface LocalProduct { path: string; product: string }
export interface Service extends NativeServiceDefinition { type: string }
export interface NativeModule {
  module: string;
  sources: string[];
  views: Extension[];
  services?: Service[];
  packages?: LocalProduct[];
}

const types = { string: "String", number: "Double", integer: "Int", boolean: "Bool", void: "Void" };
function swiftType(t: PropType | EventType, prefix: string) {
  const base = t.replace("?", "").replace("[]", "");
  const name = Object.hasOwn(types, base) ? types[base as keyof typeof types] : prefix + base;
  return (t.includes("[]") ? "[" + name + "]" : name) + (t.endsWith("?") ? "?" : "");
}
const reserved = new Set(["ForeignViewsModules", "ForeignViewsNative", "SwiftUI", "AppKit", "Swift", "Foundation",
  "NativeContext","NativeBindingUpdate","Binding","NativeRegistrar","NativeChildren","NativeComponent","NativeControllerComponent","NativeSwiftComponent","ForeignViewsBindings",
  "NativeService","NativeServiceOperation","NativeServiceFailure","NativeRecord","NativeFieldValue","NativeBudget","Codable","Sendable","Equatable","Encodable","Decodable",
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

function records(raw: unknown) {
  return Object.fromEntries(Object.entries(object(raw, "records")).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name, fields]) => [name, dictionary<PropType>(fields)]));
}

function interfaceStamp(kind: string, spec: unknown) {
  return createHash("sha256").update(JSON.stringify([kind, spec])).digest("hex").slice(0,32);
}

function nativeName(raw: unknown) {
  if (typeof raw !== "string" || raw.startsWith("appkit.") || raw.startsWith("foreign."))
    throw Error("Choose an app-specific versioned name");
  return raw;
}

/** Describe one concrete initializer call. All expressions come from fields
 * already checked by the view schema. Swift resolves overloads and generics. */
function parseInitializer(raw: unknown, spec: NativeDefinition): SwiftInitializer {
  const input = object(raw, "SwiftUI initializer");
  keys(input, ["type", "arguments", "minimumMacOS"]);
  const type = identifier(input.type);
  const { minimumMacOS } = input;
  if (minimumMacOS !== undefined &&
      (typeof minimumMacOS !== "string" || !/^(?:2[6-9]|[3-9][0-9])\.(?:0|[1-9][0-9]?)$/.test(minimumMacOS)))
    throw Error("Expected a minimumMacOS string such as 26.1");
  if (!Array.isArray(input.arguments) || input.arguments.length > 64)
    throw Error("Expected an ordered list of up to 64 SwiftUI initializer arguments");
  if (spec.records || (spec.children && !spec.slots))
    throw Error("Use scalar properties and named slots with a SwiftUI initializer");
  const missing = new Set<string>();
  for (const [key, value] of Object.entries(spec.props)) {
    if (!scalar(value.replace(/\?$/, ""))) throw Error("Expected a scalar initializer value for " + key);
    missing.add((Object.hasOwn(spec.bindings ?? {}, key) ? "binding:" : "value:") + key);
  }
  const edits = new Set(Object.values(spec.bindings ?? {}));
  for (const [name, value] of Object.entries(spec.events)) {
    if (edits.has(name)) continue;
    if (value !== "void") throw Error("Initializer actions must be void events");
    missing.add("action:" + name);
  }
  for (const name of spec.slots ?? []) missing.add("slot:" + name);
  const args = input.arguments.map((raw): InitializerArgument => {
    const arg = object(raw, "initializer argument");
    keys(arg, ["label", "value", "binding", "action", "slot"]);
    const label = arg.label;
    if (typeof label !== "string" || !/^(?:_|[a-zA-Z][a-zA-Z0-9_]{0,63})$/.test(label))
      throw Error("Expected a Swift argument label or _ for an unlabeled argument");
    const names = Object.keys(arg).filter(key => key !== "label");
    const key = names[0], name = arg[key];
    if (names.length !== 1 || typeof name !== "string" || !missing.delete(key + ":" + name))
      throw Error("Expected exactly one unused value, binding, action or slot for " + label);
    return { label, [key]: name } as InitializerArgument;
  });
  if (missing.size) throw Error("Unused initializer fields in " + spec.name + " " + [...missing].join(", "));
  return { type, arguments: args, ...(minimumMacOS && { minimumMacOS }) };
}

function initializerBody(type: string, init: SwiftInitializer) {
  const args = init.arguments;
  const expressions = args.map(arg => {
    const prefix = arg.label === "_" ? "" : arg.label + ": ";
    if ("value" in arg) return prefix + "options.`" + arg.value + "`";
    if ("binding" in arg) return prefix + "bindings.`" + arg.binding + "`";
    if ("action" in arg) return prefix + "{ events." + arg.action + "() }";
    return prefix + "{ slots.`" + arg.slot + "` }";
  });
  return [
    ...(args.some(a => "binding" in a) ? ["        let bindings = " + type + "Bindings(context, options)"] : []),
    ...(args.some(a => "action" in a) ? ["        let events = " + type + "Events(context: context)"] : []),
    ...(args.some(a => "slot" in a) ? ["        let slots = " + type + "Slots(children)"] : []),
    "        SwiftUI." + init.type + "(" + expressions.join(", ") + ")",
  ];
}

function parseService(raw: unknown): Service {
  const s = object(raw, "service");
  keys(s, ["type", "name", "methods", "records"]);
  const type = identifier(s.type);
  const methods = Object.fromEntries(Object.entries(object(s.methods, "service methods"))
    .sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, raw]) => {
      const method = object(raw, "service method");
      keys(method, ["input", "output"]);
      return [name, { input: method.input as EventType, output: method.output as EventType }];
    }));
  const spec = serviceShape({ name: nativeName(s.name), methods, ...(s.records !== undefined && { records: records(s.records) }) });
  return { type, ...spec, contract: interfaceStamp("service", spec) };
}

/** Reject code-like identifiers before generating either Swift or TypeScript.
 * Module sources and any local library products are explicit build inputs. */
export function parseModule(raw: unknown): NativeModule {
  const m = object(raw, "native module");
  keys(m, ["module","sources","views","services","packages"]);
  const module = identifier(m.module);
  const sources = m.sources === undefined ? [] : m.sources;
  if (!Array.isArray(sources) || sources.some(s => typeof s !== "string" ||
    !/^[a-zA-Z][a-zA-Z0-9_+-]{0,119}\.swift$/.test(s) || /^(package|main|bindings)\.swift$/i.test(s)) ||
    new Set(sources.map(s => s.toLowerCase())).size !== sources.length)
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
  if (m.services !== undefined && (!Array.isArray(m.services) || !m.services.length))
    throw Error("Expected a list of services in " + module);
  const services = m.services?.map(parseService);
  const entries = m.views === undefined ? [] : m.views;
  if (!Array.isArray(entries) || (!entries.length && !services)) throw Error("Expected views or services in " + module);
  const views = entries.map((item): Extension => {
    const v = object(item, "view");
    keys(v, ["type","kind","name","props","events","children","binary","slots","commands","bindings","records","initializer","control"]);
    const type = identifier(v.type);
    if (v.kind !== "appkit" && v.kind !== "controller" && v.kind !== "swiftui")
      throw Error("Expected appkit, controller or swiftui for " + type);
    if (v.kind === "controller" && v.children) throw Error("A controller owns its native content and cannot take children");
    if ((v.children !== undefined && typeof v.children !== "boolean") ||
        (v.binary !== undefined && typeof v.binary !== "boolean") || (v.kind === "swiftui" && v.binary))
      throw Error("Invalid child or binary options for " + type);
    if (v.control !== undefined && v.kind !== "appkit")
      throw Error("Control declarations require the appkit kind");
    if (v.bindings !== undefined && v.kind !== "swiftui" && v.control === undefined)
      throw Error("Bindings require a SwiftUI view or a generated AppKit control");
    if (v.commands !== undefined && v.kind === "swiftui")
      throw Error("Commands require a retained AppKit component");
    if (v.slots !== undefined && (v.kind !== "swiftui" || !Array.isArray(v.slots) || v.children !== undefined))
      throw Error("Use either slots or children on a SwiftUI container");
    const empty = v.initializer === undefined && v.control === undefined ? undefined : {};
    const spec = defineNativeView({ name: nativeName(v.name),
      props: dictionary<PropType>(v.props === undefined ? empty : v.props),
      events: dictionary<EventType>(v.events === undefined ? empty : v.events),
      children: v.slots !== undefined || v.children === true, binary: v.binary === true,
      ...(v.records !== undefined && { records: records(v.records) }),
      ...(v.slots !== undefined && { slots: v.slots as string[] }),
      ...(v.bindings !== undefined && { bindings: dictionary<string>(v.bindings) }),
      ...(v.commands !== undefined && { commands: dictionary<EventType>(v.commands) }) });
    if (v.initializer !== undefined && v.kind !== "swiftui") throw Error("Only SwiftUI views support initializers");
    const view = v.initializer !== undefined ? { ...spec, initializer: parseInitializer(v.initializer, spec) }
      : v.control !== undefined ? { ...spec, control: parseControl(v.control,spec) } : spec;
    const contract = interfaceStamp(v.kind, view);
    return { type, kind: v.kind, ...view, contract };
  });
  if (!sources.length && (services || views.some(view => !view.initializer && !view.control)))
    throw Error("List Swift source filenames for handwritten views and services in " + module);
  return { module, sources, views, ...(services && { services }), ...(packages && { packages }) };
}

export function checkNames(modules: NativeModule[]) {
  const types = new Set<string>(), components = new Set<string>(), targets = new Set<string>();
  function unique(used: Set<string>, id: string) {
    if (used.has(id)) throw Error("Duplicate native module or component " + id);
    used.add(id);
  }
  for (const m of modules) {
    unique(targets, m.module.toLowerCase());
    for (const service of m.services ?? []) {
      unique(components, service.name);
      for (const suffix of ["", "Factory", ...Object.keys(service.records ?? {})]) unique(types, service.type + suffix);
    }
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
  const services = modules.flatMap(m => m.services ?? []);
  const symbols = [
    ...(views.length ? ["defineNativeView", "ModuleView"] : []),
    ...(services.length ? ["defineNativeService"] : []),
    ...(views.some(v => v.slots) ? ["SlottedView", "type NativeSlots"] : []),
    ...([...views,...services].some(v => v.records) ? ["type NativeRecord"] : []),
    ...(views.length ? ["type NativeProps", "type View"] : []),
  ];
  const lines = [header, 'import { ' + symbols.join(", ") + ' } from "@foreign-views/core";'];
  for (const { type, kind, initializer, control, ...spec } of views) {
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
  for (const { type, ...spec } of services) {
    lines.push("", "export const " + type + " = defineNativeService(" + JSON.stringify(spec, null, 2) + ");",
      ...Object.keys(spec.records ?? {}).map(name => "export type " + type + name +
        " = NativeRecord<typeof " + type + ", " + JSON.stringify(name) + ">;"));
  }
  lines.push("", "export const requiredViews = [" + views.map(v => v.type).join(", ") + "] as const;");
  if (services.length) lines.push("export const requiredServices = [" + services.map(s => s.type).join(", ") + "] as const;",
    "export const requiredNative = [...requiredViews, ...requiredServices] as const;");
  return lines.join("\n") + "\n";
}

export function generateSwift(m: NativeModule) {
  checkNames([m]);
  const lines = [header, "import ForeignViewsModules", "import SwiftUI"];
  if (m.views.some(v => v.control)) lines.push("import AppKit");
  function validator(fields: Readonly<Record<string, PropType>>, record: boolean, guards: string[] = []) {
    lines.push("    func validateNative(_ budget: inout NativeBudget) throws {");
    if (record) lines.push("        try budget.take()");
    for (const key of Object.keys(fields)) lines.push("        try self.`" + key + "`.validateNative(&budget)");
    lines.push(...guards,"    }");
  }
  function writeRecords(type: string, records?: Records) {
    for (const [name, fields] of Object.entries(records ?? {})) {
      lines.push("", "struct " + type + name + ": Codable, Sendable, Equatable, NativeFieldValue {");
      for (const [key, value] of Object.entries(fields))
        lines.push("    " + (value.endsWith("?") ? "var" : "let") + " `" + key + "`: " + swiftType(value, type));
      validator(fields, true);
      lines.push("}");
    }
  }
  for (const { type, methods, records } of m.services ?? []) {
    writeRecords(type, records);
    lines.push("", "private enum " + type + "Factory: NativeService {",
      "    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation {", "        switch call.name {");
    for (const [name, { input, output }] of Object.entries(methods)) {
      const empty = input === "void";
      lines.push("        case " + JSON.stringify(name) + ":",
        empty ? "            try call.noValue()" : "            let value = try call.value(" + swiftType(input, type) + ".self)",
        "            return NativeServiceOperation { () async throws -> " + swiftType(output, type) + " in",
        "                try await " + type + ".`" + name + "`(" + (empty ? "" : "value") + ")",
        "            }");
    }
    lines.push("        default: throw NativeModuleError.invalidCommand", "        }", "    }", "}");
  }
  for (const { type, kind, children, slots, props, events, commands, bindings, records, initializer, control } of m.views) {
    const swift = (t: PropType | EventType) => swiftType(t, type);
    writeRecords(type, records);
    const validate = !!control || Object.values(props).some(value => /^[A-Z]|\[\]|^integer/.test(value));
    lines.push("", "struct " + type + "Options: Decodable, Sendable" + (validate ? ", NativeFieldValue" : "") + " {");
    for (const [key, value] of Object.entries(props)) lines.push("    let `" + key + "`: " + swift(value));
    if (bindings) lines.push("    let editSequences: [String: Int]?");
    if (validate) validator(props, false, control ? controlGuards(control) : []);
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
    if (bindings && kind === "swiftui") {
      lines.push("", "@MainActor struct " + type + "Bindings {");
      for (const key of Object.keys(bindings)) lines.push("    let `" + key + "`: Binding<" + swift(props[key]) + ">");
      lines.push("    init(_ context: NativeContext, _ options: " + type + "Options) {");
      for (const key of Object.keys(bindings))
        lines.push("        self.`" + key + "` = context.binding(" + JSON.stringify(key) + ", fallback: options.`" + key + "`)");
      lines.push("    }", "}");
    }
    const updates = bindings ? ["    static func bindings(_ options: " + type + "Options) -> [NativeBindingUpdate] {", "        [",
        ...Object.entries(bindings).map(([key, event]) =>
          "            NativeBindingUpdate(" + JSON.stringify(key) + ", options.`" + key + "`, event: " +
          JSON.stringify(event) + ", revision: options.editSequences?[" + JSON.stringify(key) + "]),"),
        "        ]", "    }"] : [];
    if (control) lines.push(...controlBody(type,control,bindings,updates));
    const os = initializer?.minimumMacOS;
    if (kind === "swiftui") lines.push("", ...(os ? ["@available(macOS " + os + ", *)"] : []),
      "@MainActor private enum " + type + "Factory: NativeSwiftComponent {",
      "    static let acceptsChildren = " + !!children,
      ...(slots ? ["    static let slotNames = " + JSON.stringify(slots)] : []),
      ...updates,
      "    static func body(_ options: " + type + "Options, context: NativeContext, children: NativeChildren) -> some View {",
      ...(initializer ? initializerBody(type, initializer) : [
        "        " + type + "(options: options, events: " + type + "Events(context: context)" +
          (bindings ? ", bindings: " + type + "Bindings(context, options)" : "") +
          (slots ? ", slots: " + type + "Slots(children)" : children ? ", children: children" : "") + ")",
      ]),
      "    }", "}");
  }
  lines.push("", "@MainActor public enum ForeignViewsBindings {", "    public static func install(in registry: any NativeRegistrar) throws {");
  for (const { name, type, contract } of m.services ?? []) {
    lines.push("        try registry.registerService(" + JSON.stringify(name) + ", " + type +
      "Factory.self, contract: " + JSON.stringify(contract) + ")");
  }
  for (const {name, type, kind, contract, children, commands, initializer, control} of m.views) {
    const os = initializer?.minimumMacOS ?? control?.minimumMacOS;
    const fn = kind === "swiftui" ? "registerSwiftUI" : kind === "controller" ? "registerController" : "register";
    if (kind !== "swiftui" && !control) lines.push("        let _: " + type + "Options.Type = " + type + ".Options.self");
    if (commands) lines.push("        let _: " + type + "Command.Type = " + type + ".Command.self");
    if (os) lines.push("        if #available(macOS " + os + ", *) {");
    lines.push((os ? "    " : "") + "        try registry." + fn + "(" + JSON.stringify(name) + ", " + type + (kind === "swiftui" || control ? "Factory" : "") +
      ".self, contract: " + JSON.stringify(contract) + (kind === "appkit" ? ", acceptsChildren: " + !!children : "") + ")");
    if (os) lines.push("        }");
  }
  lines.push("    }", "}");
  return lines.join("\n") + "\n";
}
