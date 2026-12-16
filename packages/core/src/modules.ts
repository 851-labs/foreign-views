import type { NativeServiceDefinition } from "./services";
import type { Props } from "./schema";
import type { Style } from "./components";

import { checkedValue, isField, scalar, validateRecords, type Value, type Options,
  type PropType, type EventType, type Records } from "./records";
export type { ValueType, PropType, EventType, Records } from "./records";

export interface NativeDefinition {
  name: string;
  props: Readonly<Record<string, PropType>>;
  records?: Records;
  events: Readonly<Record<string, EventType>>;
  /** Prop → native edit event. Each pair tracks local edits independently. */
  bindings?: Readonly<Record<string, string>>;
  /** Fire-and-forget operations on a retained native object. */
  commands?: Readonly<Record<string, EventType>>;
  children?: boolean;
  /** Named groups in declaration order. A group can contain any number of views. */
  slots?: readonly string[];
  binary?: boolean;
  /** A revisioned native text delegate emits onChange with its own edit number. */
  textInput?: boolean;
  /** A generated interface fingerprint for explicitly linked extensions. */
  contract?: string;
}

export interface NativeCapability {
  name: string;
  kind: "appkit" | "controller" | "swiftui" | "service";
  children: boolean;
  contract?: string;
}

export function supportsNativeView(definition: NativeDefinition, available: readonly NativeCapability[]) {
  return available.some(item => item.kind !== "service" && item.name === definition.name && item.children === !!definition.children &&
    item.contract === definition.contract);
}

export type NativeRequirement = NativeDefinition | NativeServiceDefinition;

export function supportsNativeService(service: NativeServiceDefinition, available: readonly NativeCapability[]) {
  return available.some(item => item.kind === "service" && item.name === service.name && item.contract === service.contract);
}

export function requireNativeViews(required: readonly NativeRequirement[], available: readonly NativeCapability[]) {
  for (const view of required) {
    if ("methods" in view) {
      if (!supportsNativeService(view, available))
        throw Error("Missing or incompatible native service " + view.name + ". Regenerate bindings and rebuild the native host.");
    } else if (!supportsNativeView(view, available)) {
      const hint = view.name.startsWith("appkit.")
        ? "Import the control or rebuild with --all-native."
        : "Regenerate bindings and rebuild the native host.";
      throw Error("Missing or incompatible native component " + view.name + ". " + hint);
    }
  }
}

export type NativeRecord<D extends { records: Records }, K extends keyof D["records"]> =
  Options<D["records"][K], D>;
export interface NativeEdit {
  readonly revision: number;
  /** False after another edit, an explicit reset or unmount. */
  isCurrent(): boolean;
}
export type TextEdit = NativeEdit;
type EditEvent<D extends NativeDefinition> = D extends { textInput: true } ? "onChange" :
  D extends { bindings: infer B } ? B[keyof B] : never;
type Handlers<D extends NativeDefinition> = { [K in keyof D["events"]]?: K extends EditEvent<D>
  ? (value: Value<D["events"][K], D>, edit: NativeEdit) => void
  : (value: Value<D["events"][K], D>) => void };
export type NativeCommand<D extends NativeDefinition> = D extends { commands: infer C }
  ? { [K in keyof C & string]: C[K] extends "void" ? [name: K] : [name: K, value: Value<C[K], D>] }[keyof C & string]
  : never;
export interface NativeHandle<D extends NativeDefinition> {
  readonly id: number;
  command(...args: NativeCommand<D>): void;
}
export type NativeLayout = Pick<Style, "width" | "height" | "minWidth" | "minHeight" | "maxWidth" |
  "maxHeight" | "grow" | "fill" | "opacity" | "hidden" | "disabled" | "accessible" | "accessibilityHidden" | "help" | "bindProps">;
export type NativeSlots<D extends NativeDefinition, Child> =
  D extends { slots: readonly (infer S extends string)[] } ? { [K in S]: Child } : never;
export type NativeProps<D extends NativeDefinition, Child = never> =
  Options<D["props"], D> & Handlers<D> & { layout?: NativeLayout; menuBar?: Style["menuBar"] } &
  (D extends { binary: true } ? { data?: Uint8Array } : {}) &
  (D extends { slots: readonly string[] }
    ? [Child] extends [never] ? {} : { slots: NativeSlots<D, Child>; children?: never }
    : D extends { children: true } ? { children?: Child } : {});

const reserved = new Set(["children", "slots", "key", "ref", "definition", "data", "layout", "bind", "sourceLocation",
  "prototype", "constructor", "__proto__", "editSequence", "editSequences", "menuBar"]);
const sizes = new Set(["width","height","minWidth","minHeight","maxWidth","maxHeight"]);

/** Describe compiled functionality. Definitions have no process-global side effects. */
export function defineNativeView<const D extends NativeDefinition>(spec: D): D {
  if (typeof spec.name !== "string" || (spec.contract != null && !/^[a-f0-9]{32}$/.test(spec.contract)))
    throw TypeError("Invalid native component declaration");
  if (!/^[a-zA-Z][\w.-]{0,119}@[1-9][0-9]{0,5}$/.test(spec.name)) {
    throw TypeError("Use a versioned native component ID, for example app.table@1");
  }
  const records = spec.records !== undefined ? validateRecords(spec.records) : undefined;
  if (spec.slots !== undefined) {
    if (!spec.children || !Array.isArray(spec.slots) || !spec.slots.length || spec.slots.length > 64 ||
        spec.slots.some(key => typeof key !== "string" || !/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) ||
          reserved.has(key) || key === "self") || spec.slots.length !== new Set(spec.slots).size)
      throw TypeError("Expected distinct slot names on a container");
  }
  if (spec.textInput && (spec.events.onChange !== "string" || "revision" in spec.props))
    throw TypeError("Revisioned text inputs require a string onChange and manage their own revision");
  for (const [key, value] of Object.entries(spec.props)) {
    if (!/^[a-zA-Z]\w*$/.test(key) || reserved.has(key) || /^on[A-Z]/.test(key) ||
        !isField(records, value, true)) throw TypeError("Invalid native property " + key);
  }
  for (const [key, value] of Object.entries(spec.events)) {
    if (!/^on[A-Z]\w*$/.test(key) || !isField(records, value, false))
      throw TypeError("Invalid native event " + key);
  }
  if (spec.bindings !== undefined) {
    if (!spec.bindings || typeof spec.bindings !== "object" || Array.isArray(spec.bindings) ||
        spec.textInput || spec.binary || spec.commands || "revision" in spec.props)
      throw TypeError("Bindings require an unversioned SwiftUI value");
    const pairs = Object.entries(spec.bindings);
    if (!pairs.length || pairs.length > 64 || new Set(Object.values(spec.bindings)).size !== pairs.length)
      throw TypeError("Declare 1–64 bindings using distinct events");
    for (const [name, event] of pairs) {
      if (!Object.hasOwn(spec.props, name) || typeof event !== "string" ||
          !Object.hasOwn(spec.events, event) || !scalar(spec.props[name]) || spec.props[name] !== spec.events[event])
        throw TypeError("Binding " + name + " needs a required prop and an event of the same type");
    }
  }
  if (spec.commands !== undefined) {
    if (!spec.commands || typeof spec.commands !== "object" || Array.isArray(spec.commands))
      throw TypeError("Invalid native commands");
    const commands = Object.entries(spec.commands);
    if (!commands.length || commands.length > 128 || commands.some(([key, type]) =>
      !/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) || reserved.has(key) || key === "self" ||
      typeof type !== "string" || !isField(records, type, false))) throw TypeError("Invalid native commands");
  }
  return Object.freeze({ ...spec, ...(records && { records }), ...(spec.commands && { commands: Object.freeze({ ...spec.commands }) }),
    ...(spec.bindings && { bindings: Object.freeze({ ...spec.bindings }) }),
    ...(spec.slots && { slots: Object.freeze([...spec.slots]) }),
    props: Object.freeze({ ...spec.props }), events: Object.freeze({ ...spec.events }) });
}

/** An identity boundary for a SwiftUI content group. It adds no layout or hosting view. */
export const nativeSlot = defineNativeView({
  name: "foreign.slot@1", props: { name: "string" }, events: {}, children: true,
});

/** Validate names before mounting any children. Object key order is irrelevant. */
export function orderedSlots<T>(definition: NativeDefinition, slots: unknown, children?: unknown): [string, T][] {
  const names = definition.slots;
  if (children !== undefined) throw TypeError(definition.name + " takes slots instead of children");
  if (!names || !slots || typeof slots !== "object" || Array.isArray(slots))
    throw TypeError("Expected named slots for " + definition.name);
  for (const name of Object.keys(slots))
    if (!names.includes(name)) throw TypeError("Unknown slot " + name + " for " + definition.name);
  const seen = new Set<unknown>();
  return names.map(name => {
    const value = Object.hasOwn(slots, name) ? (slots as Record<string, T>)[name] : undefined;
    if (value == null || typeof value === "boolean") throw TypeError("Missing slot " + name + " for " + definition.name);
    if (typeof value === "object" || typeof value === "function") {
      if (seen.has(value)) throw TypeError("A view cannot fill two slots in " + definition.name);
      seen.add(value);
    }
    return [name, value];
  });
}

/** Commands are ephemeral. Never retain their values as part of a view's props. */
export function encodeCommand(spec: NativeDefinition, name: string, args: readonly unknown[]) {
  if (!spec.commands || typeof name !== "string" || !Object.hasOwn(spec.commands, name))
    throw TypeError("Unknown command " + name + " on " + spec.name);
  const type = spec.commands[name];
  if (args.length !== (type === "void" ? 0 : 1))
    throw TypeError(spec.name + " expected " + type + " for " + name);
  const payload = JSON.stringify({ name, value: checkedValue(spec.records, type, args[0], spec.name + "." + name) });
  if (payload.length > 65536 || new TextEncoder().encode(payload).length > 65536)
    throw RangeError("Native commands are limited to 64 KiB");
  return payload;
}

export function nativeLayout(layout: NativeLayout = {}): Props {
  const result: Props = {};
  for (const [name, val] of Object.entries(layout)) {
    if (val === undefined || name === "bindProps") continue;
    if (sizes.has(name) ? typeof val !== "number" || !Number.isFinite(val) || val < 0 :
        name === "opacity" ? typeof val !== "number" || !(val >= 0 && val <= 1) :
        name === "accessible" || name === "help" ? typeof val !== "string" :
        !["grow", "fill", "hidden", "disabled", "accessibilityHidden"].includes(name) || typeof val !== "boolean")
      throw TypeError("Invalid native layout " + name);
    result[name] = val;
  }
  return result;
}

/** Small configuration records and large typed buffers travel in separate fields.
 * A selection or layout patch must never resend an unchanged dataset. */
export function encodeModule(input: Props, editSequence = 0, editSequences?: Record<string, number>): Props {
  const spec = input.definition as NativeDefinition;
  if (!spec?.name) throw TypeError("Missing native component definition");
  const config: Props = Object.create(null);
  const budget = { remaining: 65_536 };
  if (spec.contract) config.$contract = spec.contract;
  if (spec.textInput && editSequence) config.editSequence = editSequence;
  if (spec.bindings && editSequences) config.editSequences = editSequences;
  for (const [key, type] of Object.entries(spec.props)) {
    const value = input[key], optional = type.endsWith("?");
    if (optional && value === undefined) continue;
    config[key] = checkedValue(spec.records, optional ? type.slice(0,-1) : type, value, spec.name + "." + key, budget);
  }
  for (const key of Object.keys(input)) {
    if (key === "definition" || key === "ref" || key === "layout" || key === "menuBar" || key === "sourceLocation" ||
        (key === "children" && (spec.children || input[key] == null)) ||
        (key === "data" && spec.binary) || Object.hasOwn(spec.props, key)) continue;
    if (Object.hasOwn(spec.events, key)) {
      if (input[key] !== undefined && typeof input[key] !== "function")
        throw TypeError(spec.name + " expected a function for " + key);
    } else throw TypeError("Unknown " + spec.name + " property " + key);
  }
  const nativeConfig = JSON.stringify(config);
  if (nativeConfig.length > 1_048_576 && new TextEncoder().encode(nativeConfig).length > 4 * 1024 * 1024)
    throw RangeError("Native configuration exceeds 4 MiB. Use a binary payload for bulk data.");
  const properties: Props = { ...nativeLayout(input.layout as NativeLayout), nativeType: spec.name, nativeConfig };
  if (input.data !== undefined) {
    if (!(input.data instanceof Uint8Array)) throw TypeError("Expected Uint8Array data");
    properties.nativeData = input.data;
  }
  return properties;
}

/** The native emitter cannot call an arbitrary JavaScript method by name. */
export function dispatchModule(input: Props, payload: string, acceptEdit?: (binding?: string) => NativeEdit | undefined) {
  const spec = input.definition as NativeDefinition;
  if (payload.length > 1_048_576 && new TextEncoder().encode(payload).length > 4 * 1024 * 1024)
    throw RangeError("Native event exceeds 4 MiB");
  const event: unknown = JSON.parse(payload);
  if (typeof event !== "object" || !event || !("name" in event) || typeof event.name !== "string" ||
      !Object.hasOwn(spec.events, event.name)) throw TypeError("Undeclared native event");
  const type = spec.events[event.name];
  let value: unknown;
  try {
    value = checkedValue(spec.records, type, "value" in event ? event.value : undefined, spec.name + "." + event.name);
  } catch (cause) {
    throw TypeError("Invalid native event value. " + (cause as Error).message, { cause });
  }
  // Validate before advancing any revision. onSubmit never advances an edit.
  const binding = spec.bindings && Object.keys(spec.bindings).find(key => spec.bindings![key] === event.name);
  const editing = binding !== undefined || (spec.textInput && event.name === "onChange");
  const edit = editing ? acceptEdit?.(binding) : undefined;
  if (editing && !edit) return;
  const handler = input[event.name];
  if (typeof handler === "function") {
    if (edit) handler(value, edit);
    else if (type === "void") handler();
    else handler(value);
  }
}
