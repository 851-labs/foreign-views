import { createHash } from "node:crypto";
import { parseModule, type InitializerArgument } from "@foreign-views/core/generator";
import type { ValueType } from "@foreign-views/core";

// Read only the public signature fragments. Never copy Apple documentation
// or treat Swift expressions (including defaults) as source code.
type Availability = {
  domain: string;
  introduced?: { major: number; minor?: number; patch?: number };
  isUnconditionallyDeprecated?: boolean;
  isUnconditionallyUnavailable?: boolean;
  deprecated?: { major: number };
  obsoleted?: { major: number };
};
type Fragment = { kind: string; spelling: string };
type Parameter = { name: string; internalName?: string; declarationFragments: Fragment[] };
type Symbol = {
  identifier: { precise: string };
  kind: { identifier: string };
  pathComponents: string[];
  accessLevel?: string;
  availability?: Availability[];
  functionSignature?: { parameters?: Parameter[] };
  swiftGenerics?: { constraints?: { lhs: string; rhs: string; kind: string }[] };
  declarationFragments?: Fragment[];
};
export type Graph = {
  symbols: Symbol[];
  relationships: { kind: string; source: string; target: string; targetFallback?: string }[];
};

type Argument = {
  label: string;
  name: string;
  defaulted: boolean;
  type: string;
  builder: boolean;
};
type Input = {
  type: string; kind: "swiftui"; name: string;
  props: Record<string, string>;
  events: Record<string, string>;
  bindings?: Record<string, string>;
  slots?: string[];
  initializer: { type: string; arguments: InitializerArgument[]; minimumMacOS?: string };
};

export interface Form {
  id: string;
  call: string;
  declaration: Input;
}

export interface Entry {
  name: string;
  initializers: number;
  forms: Form[];
  skipped: Record<string, number>;
}

export function manifest(form: Form) {
  return { module: "SystemControls", views: [form.declaration] };
}

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function availability(view: Symbol, initializer: Symbol) {
  let version = 2600;
  for (const item of [...view.availability ?? [], ...initializer.availability ?? []]) {
    if (item.domain !== "macOS" && item.domain !== "*") continue;
    if (item.isUnconditionallyDeprecated || item.isUnconditionallyUnavailable ||
        (item.deprecated && item.deprecated.major < 10_000) || item.obsoleted)
      throw Error("Deprecated or unavailable");
    if (item.introduced) {
      const { major, minor = 0, patch } = item.introduced;
      if (patch && major >= 26) throw Error("Patch-level availability");
      version = Math.max(version, major * 100 + minor);
    }
  }
  if (version > 2600) return Math.floor(version / 100) + "." + version % 100;
}

function parameters(symbol: Symbol): Argument[] {
  const fragments = symbol.declarationFragments ?? [];
  const list = symbol.functionSignature?.parameters ?? [];
  // Unlike the type fragments, the declaration keeps both '_' and defaults.
  const labels = fragments.flatMap((part, index) => part.kind === "externalParam" ? [index] : []);
  if (labels.length !== list.length) throw Error("Incomplete parameter labels");
  const where = fragments.findIndex(f => f.kind === "keyword" && f.spelling === "where");
  return list.map((param, index) => {
    const label = fragments[labels[index]].spelling;
    const name = label === "_" ? param.internalName ?? param.name : label;
    const declaration = fragments.slice(labels[index], labels[index+1] ?? (where < 0 ? undefined : where));
    const defaulted = declaration.some(part => part.kind === "text" && /\s=\s/.test(part.spelling));
    const text = param.declarationFragments.map(f => f.spelling).join("");
    if (!text.includes(":")) throw Error("Incomplete parameter type");
    const type = text.slice(text.indexOf(":")+1).replace(/@(MainActor|Sendable|escaping|preconcurrency)\b/g, "")
      .replaceAll("Swift.", "").replace(/\s+/g,"");
    return { label, name, type, defaulted, builder:/@(Content|View)Builder\b/.test(text) };
  });
}

function valueType(type: string, symbol: Symbol): ValueType | undefined {
  const constraints = symbol.swiftGenerics?.constraints ?? [];
  const values = constraints.filter(c => c.lhs === type).map(c => c.rhs);
  if (type === "String" || values.includes("StringProtocol") || values.includes("String")) return "string";
  if (type === "Bool") return "boolean";
  if (["Double","CGFloat"].includes(type) || values.includes("BinaryFloatingPoint")) return "number";
  if (type === "Int" || values.includes("Strideable") || values.includes("BinaryInteger")) return "integer";
  if (type.endsWith(".Stride")) return valueType(type.slice(0,-7), symbol);
}

function add(decl: Input, arg: Argument, symbol: Symbol) {
  const { label, name, type } = arg;
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || Object.hasOwn(Object.prototype, name))
    throw Error("Outside the manifest grammar");
  const args = decl.initializer.arguments;
  if (arg.builder && /^\(\)->[A-Za-z]\w*$/.test(type)) {
    (decl.slots ??= []).push(name);
    args.push({label, slot:name});
  } else if (type === "()->Void" || type === "(()->Void)?") {
    const event = name === "action" ? "onPress" : /^on[A-Z]/.test(name) ? name : "on" + upper(name);
    decl.events[event] = "void";
    args.push({label, action:event});
  } else {
    const binding = /^Binding<(\w+)>$/.exec(type);
    const scalar = valueType(binding?.[1] ?? type.replace(/\?$/, ""), symbol);
    if (!scalar) {
      if (arg.defaulted) return; // Keep Apple's default for unsupported values.
      if (arg.builder) throw Error("Builder with arguments");
      if (type.includes("->")) throw Error("Callback with a value");
      if (type.startsWith("Binding<")) throw Error("Non-scalar binding");
      throw Error("Framework or generic value");
    }
    // Swift promotes a Double to CGFloat? but cannot convert Double? to
    // CGFloat?. The shorter form already covers an omitted spacing value.
    const optional = type.endsWith("?") && type !== "CGFloat?";
    decl.props[name] = scalar + (optional ? "?" : "");
    if (binding) {
      const event = "on" + upper(name) + "Change";
      (decl.bindings ??= Object.create(null))[name] = event;
      decl.events[event] = scalar;
      args.push({label, binding:name});
    } else args.push({label, value:name});
  }
}

function classify(symbol: Symbol, view: Symbol, name: string, withDefaults: boolean): Form {
  const minimumMacOS = availability(view, symbol);
  const decl: Input = {
    type: "System" + name, kind:"swiftui", name:"system." + name.toLowerCase() + "@1",
    props:Object.create(null), events:Object.create(null),
    initializer:{ type:name, arguments:[], ...(minimumMacOS && { minimumMacOS }) },
  };
  for (const arg of parameters(symbol)) if (!arg.defaulted || withDefaults) add(decl,arg,symbol);
  const bindings = Object.entries(decl.bindings ?? {});
  if (bindings.length === 1 && !Object.hasOwn(decl.events,"onChange")) {
    const [prop, event] = bindings[0];
    decl.events.onChange = decl.events[event];
    delete decl.events[event];
    decl.bindings = { [prop]:"onChange" };
  }
  const call = name + "(" + decl.initializer.arguments.map(a => a.label + ":").join("") + ")";
  const id = createHash("sha256").update(JSON.stringify(decl)).digest("hex").slice(0,12);
  const form = {id, call, declaration:decl};
  // Apply the same safety and completeness checks that real projects use.
  try { parseModule(manifest(form)); } catch { throw Error("Outside the manifest grammar"); }
  return form;
}

export function skip(entry: Entry, reason: string) {
  entry.skipped[reason] = (entry.skipped[reason] ?? 0) + 1;
}

/** Index public top-level structs with an explicit SwiftUI.View conformance
 * in the graph. Nested declarations, protocols and inferred views are outside
 * this count. A form describes a call, not a claim to a particular overload. */
export function candidates(graphs: Graph[]): Entry[] {
  const symbols = new Map<string, Symbol>();
  for (const graph of graphs) {
    if (!Array.isArray(graph.symbols) || !Array.isArray(graph.relationships)) throw Error("Unrecognized Swift symbol graph");
    for (const symbol of graph.symbols) {
      if (!symbol.accessLevel || symbol.accessLevel === "public" || symbol.accessLevel === "open")
        symbols.set(symbol.identifier.precise, symbol);
    }
  }
  const names = new Map<string, Symbol>();
  for (const g of graphs) for (const link of g.relationships) {
    if (link.kind !== "conformsTo") continue;
    const proto = symbols.get(link.target), source = symbols.get(link.source);
    if (proto?.pathComponents.join(".") !== "View" && !/^SwiftUI(Core)?\.View$/.test(link.targetFallback ?? "")) continue;
    if (!source || source.kind.identifier !== "swift.struct" || source.pathComponents.length !== 1) continue;
    const key = source.pathComponents[0];
    if (/^[A-Z][A-Za-z0-9_]*$/.test(key)) names.set(key, source);
  }
  const entries: Entry[] = [...names.keys()].sort().map(name => ({
    name, initializers:0, forms:[], skipped:{},
  }));
  const byName = new Map(entries.map(e => [e.name, e]));
  const seen = new Set<string>();
  for (const symbol of symbols.values()) {
    const name = symbol.pathComponents[0], entry = byName.get(name);
    if (!entry || symbol.kind.identifier !== "swift.init" || symbol.pathComponents.length !== 2) continue;
    entry.initializers++;
    for (const withDefaults of [false,true]) {
      try {
        const form = classify(symbol,names.get(name)!,name,withDefaults);
        if (!seen.has(form.id)) { seen.add(form.id); entry.forms.push(form); }
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        if (!withDefaults) { skip(entry, error.message); break; }
      }
    }
  }
  for (const entry of entries) {
    if (!entry.initializers) skip(entry,"No public initializer in these graphs");
    entry.forms.sort((a,b) => a.declaration.initializer.arguments.length - b.declaration.initializer.arguments.length ||
      compare(a.call,b.call) || compare(a.id,b.id));
    entry.skipped = Object.fromEntries(Object.entries(entry.skipped).sort(([a],[b])=>compare(a,b)));
  }
  return entries;
}
