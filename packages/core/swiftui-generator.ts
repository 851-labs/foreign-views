import type { NativeDefinition } from "./modules";
import { scalar } from "./records";
import { adapted, identifier, keys, minimumVersion, object, type Adapters } from "./manifest";

export type InitializerArgument = { label: string } &
  ({ value: string } | { binding: string } | { action: string } | { slot: string });
type Literal = boolean | number | string;
export type ModifierArgument = InitializerArgument |
  { label: string; member: string } | { label: string; literal: Literal };
export interface SwiftModifier {
  name: string;
  arguments: ModifierArgument[];
}
export interface SwiftInitializer {
  type: string;
  arguments: InitializerArgument[];
  modifiers?: SwiftModifier[];
  minimumMacOS?: string;
}

function member(raw: unknown) {
  if (typeof raw !== "string" || !/^[a-z][A-Za-z0-9_]{0,63}$/.test(raw) ||
      ["self","super","init","deinit"].includes(raw)) throw Error("Expected a Swift member name");
  return raw;
}

function literal(value: unknown): Literal {
  if (typeof value === "boolean" ||
      typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ||
      typeof value === "string" && value.length <= 1024 && !/[\ud800-\udfff]/u.test(value)) return value;
  throw Error("Expected a boolean, finite number in the safe range or short Unicode string");
}

function argument(raw: unknown, missing: Set<string>): InitializerArgument;
function argument(raw: unknown, missing: Set<string>, readable: Set<string>): ModifierArgument;
function argument(raw: unknown, missing: Set<string>, readable?: Set<string>): ModifierArgument {
  const arg = object(raw, "SwiftUI argument");
  keys(arg, ["label", "value", "binding", "action", "slot", ...(readable ? ["member","literal"] : [])]);
  const label = arg.label;
  if (typeof label !== "string" || !/^(?:_|[a-zA-Z][a-zA-Z0-9_]{0,63})$/.test(label))
    throw Error("Expected a Swift argument label or _ for an unlabeled argument");
  const names = Object.keys(arg).filter(key => key !== "label");
  if (names.length !== 1) throw Error("Expected exactly one argument source for " + label);
  const key = names[0], name = arg[key];
  if (key === "member") return {label, member:member(name)};
  if (key === "literal") return {label, literal:literal(name)};
  // A title can also label the accessibility element. Reusing a scalar
  // introduces no additional writer, event target or child identity.
  if (typeof name !== "string" || !(missing.delete(key + ":" + name) || key === "value" && readable?.has(name)))
    throw Error("Expected exactly one unused value, binding, action or slot for " + label);
  return { label, [key]: name } as InitializerArgument;
}

function modifiers(raw: unknown, missing: Set<string>, readable: Set<string>): SwiftModifier[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 16) throw Error("Expected up to 16 ordered SwiftUI modifiers");
  return raw.map(value => {
    const item = object(value, "SwiftUI modifier");
    keys(item, ["name", "arguments"]);
    const name = member(item.name);
    if (!Array.isArray(item.arguments) || item.arguments.length > 8)
      throw Error("List up to 8 arguments for " + name);
    return {name, arguments:item.arguments.map(a => argument(a, missing, readable))};
  });
}

/** The initializer and modifiers share one set of typed fields. Swift
 * checks the exact overloads, generic constraints and availability. */
export function parseInitializer(raw: unknown, spec: NativeDefinition): SwiftInitializer {
  const input = object(raw, "SwiftUI initializer");
  keys(input, ["type", "arguments", "modifiers", "minimumMacOS"]);
  const type = identifier(input.type);
  const minimumMacOS = minimumVersion(input.minimumMacOS);
  if (!Array.isArray(input.arguments) || input.arguments.length > 64)
    throw Error("Expected an ordered list of up to 64 SwiftUI initializer arguments");
  if (spec.records || (spec.children && !spec.slots))
    throw Error("Use scalar properties and named slots with a SwiftUI initializer");
  const missing = new Set<string>();
  const readable = new Set<string>();
  for (const [key, value] of Object.entries(spec.props)) {
    if (!scalar(value.replace(/\?$/, ""))) throw Error("Expected a scalar initializer value for " + key);
    const bound = Object.hasOwn(spec.bindings ?? {}, key);
    missing.add((bound ? "binding:" : "value:") + key);
    if (!bound) readable.add(key);
  }
  const edits = new Set(Object.values(spec.bindings ?? {}));
  for (const [name, value] of Object.entries(spec.events)) {
    if (edits.has(name)) continue;
    if (value !== "void") throw Error("Initializer actions must be void events");
    missing.add("action:" + name);
  }
  for (const name of spec.slots ?? []) missing.add("slot:" + name);
  const args = input.arguments.map(raw => argument(raw, missing));
  const chain = modifiers(input.modifiers, missing, readable);
  if (missing.size) throw Error("Unused initializer fields in " + spec.name + " " + [...missing].join(", "));
  return { type, arguments:args, ...(chain.length && {modifiers:chain}), ...(minimumMacOS && {minimumMacOS}) };
}

function swiftLiteral(value: Literal) {
  if (typeof value !== "string") return String(value);
  // Escape the backslash itself so \(...) remains data in a Swift string.
  return '"' + value.replace(/["\\\x00-\x1f\x7f-\x9f\u2028\u2029]/g,
    c => "\\u{" + c.charCodeAt(0).toString(16) + "}") + '"';
}

function call(name: string, args: ModifierArgument[], adapters?: Adapters) {
  const expressions = args.map(arg => {
    const prefix = arg.label === "_" ? "" : arg.label + ": ";
    if ("value" in arg) return prefix + adapted(adapters,arg.value,"options.`" + arg.value + "`");
    if ("binding" in arg) return prefix + adapted(adapters,arg.binding,"bindings.`" + arg.binding + "`",true);
    if ("action" in arg) return prefix + "{ events." + arg.action + "() }";
    if ("slot" in arg) return prefix + "{ slots.`" + arg.slot + "` }";
    if ("member" in arg) return prefix + "." + arg.member;
    return prefix + swiftLiteral(arg.literal);
  });
  return name + "(" + expressions.join(", ") + ")";
}

export function initializerBody(type: string, init: SwiftInitializer, adapters?: Adapters) {
  const chain = init.modifiers ?? [];
  const args = [...init.arguments, ...chain.flatMap(m => m.arguments)];
  return [
    ...(args.some(a => "binding" in a) ? ["        let bindings = " + type + "Bindings(context, options)"] : []),
    ...(args.some(a => "action" in a) ? ["        let events = " + type + "Events(context: context)"] : []),
    ...(args.some(a => "slot" in a) ? ["        let slots = " + type + "Slots(children)"] : []),
    "        SwiftUI." + call(init.type, init.arguments, adapters),
    ...chain.map(m => "            ." + call(m.name, m.arguments, adapters)),
  ];
}
