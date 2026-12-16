import { controlMember, parseModule } from "@foreign-views/core/generator";
import type { ValueType } from "@foreign-views/core";
import { availability, type Graph, type Symbol } from "../sdk/symbols";

export interface Property {
  name: string;
  owner: string;
  type: ValueType;
  adapter?: string;
  minimumMacOS?: string;
}
export interface Control {
  name: string;
  fields: Property[];
  skipped: Record<string,string>;
}

const types = new Map<string,ValueType>([["Bool","boolean"],["String","string"],["Int","integer"],["Double","number"]]);

function property(view: Symbol, field: Symbol): Property {
  const [owner,name] = field.pathComponents;
  const minimumMacOS = availability(view,field);
  if (!controlMember(name)) throw Error("Host-managed or reserved");
  const fragments = field.declarationFragments ?? [];
  if (!fragments.some(f => f.kind === "keyword" && f.spelling === "set")) throw Error("No public setter");
  const text = fragments.map(f => f.spelling).join("");
  const spelling = /:\s*([.\w]+)\s*\{/.exec(text)?.[1]?.replace(/^Swift\./,"");
  const adapter = spelling === "Date" ? "UnixMilliseconds" : spelling === "NSColor" ? "AppKitColorRGBA8" : undefined;
  const type = adapter ? "integer" : name === "state" && spelling === "NSControl.StateValue" ? "boolean" : types.get(spelling ?? "");
  if (!type) throw Error("Needs a Swift adapter");
  return {name,owner,type,...(adapter && {adapter}),...(minimumMacOS && {minimumMacOS})};
}

// Walk subclasses back to NSControl. Let the most specific declaration win,
// even when it narrows access or marks the inherited property unavailable.
export function controls(graph: Graph): Control[] {
  if (!Array.isArray(graph.symbols) || !Array.isArray(graph.relationships))
    throw Error("Unrecognized AppKit symbol graph");
  const classes = new Map<string,Symbol>();
  const members = new Map<string,Symbol[]>();
  const parent = new Map<string,string>();
  for (const symbol of graph.symbols) {
    const path = symbol.pathComponents;
    if (symbol.accessLevel && !["public","open"].includes(symbol.accessLevel)) continue;
    if (path.length === 1 && symbol.kind.identifier === "swift.class") classes.set(symbol.identifier.precise,symbol);
    if (path.length === 2 && symbol.kind.identifier === "swift.property") {
      if (!members.has(path[0])) members.set(path[0],[]);
      members.get(path[0])!.push(symbol);
    }
  }
  for (const link of graph.relationships) if (link.kind === "inheritsFrom") parent.set(link.source,link.target);
  const result: Control[] = [];
  for (const [id,view] of classes) {
    const [name] = view.pathComponents;
    if (!/^NS[A-Z][A-Za-z0-9]{0,55}$/.test(name) || name === "NSControl") continue;
    const seen = new Set<string>();
    const chain: string[] = [];
    let current: string | undefined = id;
    while (current && classes.has(current) && !seen.has(current)) {
      seen.add(current);
      const cls = classes.get(current)!.pathComponents[0];
      chain.push(cls);
      if (cls === "NSControl") break;
      current = parent.get(current);
    }
    if (chain.at(-1) !== "NSControl") continue;
    const byName = new Map<string,Symbol>();
    for (const cls of chain) for (const member of members.get(cls) ?? []) {
      const key = member.pathComponents[1];
      if (!byName.has(key)) byName.set(key,member);
    }
    const entry: Control = {name, fields:[], skipped:Object.create(null)};
    for (const key of [...byName.keys()].sort()) {
      try {
        const field = property(view,byName.get(key)!);
        entry.fields.push(field);
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        entry.skipped[key] = error.message;
      }
    }
    result.push(entry);
  }
  return result.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

export interface Selection { props?: string[]; bind?: string; press?: boolean }
const version = (s: string) => {
  const [major,minor] = s.split(".").map(Number);
  return major * 100 + minor;
};

export function declaration(entry: Control, { props=[], bind, press }: Selection) {
  if (bind && press) throw Error("Use one binding or a press action");
  if (new Set(props).size !== props.length) throw Error("Choose each property once");
  const keys = bind && !props.includes(bind) ? props.concat(bind) : props;
  if (!keys.length && !press) throw Error("Select properties to emit with --props or --bind");
  const fields = keys.map(key => {
    const found = entry.fields.find(f => f.name === key);
    if (!found) throw Error(entry.name + "." + key + " · " + (Object.hasOwn(entry.skipped,key) ?
      entry.skipped[key] : "No verified scalar property in this SDK"));
    return found;
  });
  const minimumMacOS = fields.map(f => f.minimumMacOS).filter((v):v is string => !!v)
    .sort((a,b) => version(b) - version(a))[0];
  const values = Object.fromEntries(fields.map(f => [f.name,f.type]));
  const adapters = Object.fromEntries(fields.filter(f => f.adapter).map(f => [f.name,f.adapter!]));
  const manifest = { module:"SystemControls", views:[{
    type:"System" + entry.name, kind:"appkit", name:"system." + entry.name.toLowerCase() + "@1",
    props:values, events:bind ? {onChange:values[bind]} : press ? {onPress:"void"} : {},
    ...(bind && {bindings:{[bind]:"onChange"}}),
    ...(Object.keys(adapters).length && {adapters}),
    control:{type:entry.name, properties:keys,...(press && {action:"onPress"}),...(minimumMacOS && {minimumMacOS})},
  }] };
  parseModule(manifest);
  return manifest;
}
