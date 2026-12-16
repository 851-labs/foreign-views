/** Named records are local to one native component. Containers are shallow
 * arrays. A record can itself refer to another declared record. */
export type ValueType = "string" | "boolean" | "number" | "integer";
type Atom = ValueType | Capitalize<string>;
type DataType = Atom | `${Atom}[]`;
export type PropType = DataType | `${DataType}?`;
export type EventType = DataType | "void";
export type Records = Readonly<Record<string, Readonly<Record<string, PropType>>>>;

export type Value<T, D> = T extends `${infer K}?` ? Value<K, D> :
  T extends `${infer K}[]` ? readonly Value<K, D>[] :
  T extends "string" ? string : T extends "boolean" ? boolean : T extends "void" ? void :
  T extends "number" | "integer" ? number :
  D extends { records: infer R } ? T extends keyof R ? Options<R[T], D> : never : never;
export type Options<T, D> =
  { [K in keyof T as T[K] extends `${string}?` ? never : K]: Value<T[K], D> } &
  { [K in keyof T as T[K] extends `${string}?` ? K : never]?: Value<T[K], D> };

export const scalar = (name: string) =>
  name === "string" || name === "boolean" || name === "integer" || name === "number";

function item(type: string) { return type.endsWith("[]") ? type.slice(0,-2) : type; }
function required(type: string) { return type.endsWith("?") ? type.slice(0,-1) : type; }

export function isField(records: Records | undefined, type: string, optional: boolean) {
  if (typeof type !== "string") return false;
  if (!optional && type === "void") return true;
  const name = item(optional ? required(type) : type);
  return scalar(name) || (!!records && Object.hasOwn(records, name));
}

const invalidNames = new Set(["View","Events","Slots","Command","Factory","Bindings","Options","Props"]);
const invalidKeys = new Set(["constructor","prototype","self","toJSON","validateNative","encode","hashValue"]);

function map(value: unknown) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export function validateRecords(records: Records) {
  if (!map(records) || !Object.keys(records).length || Object.keys(records).length > 64)
    throw TypeError("Expected 1–64 native records");
  const result: Record<string, Records[string]> = Object.create(null);
  for (const [name, fields] of Object.entries(records)) {
    if (!/^[A-Z][a-zA-Z0-9_]{0,63}$/.test(name) || invalidNames.has(name) || !map(fields) ||
        !Object.keys(fields).length || Object.keys(fields).length > 64) throw TypeError("Invalid record " + name);
    for (const [key, type] of Object.entries(fields)) {
      if (!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) || invalidKeys.has(key) || !isField(records, type, true))
        throw TypeError("Invalid field " + name + "." + key);
    }
    result[name] = Object.freeze({ ...fields });
  }
  const depths = new Map<string, number>();
  function depth(name: string): number {
    const known = depths.get(name);
    if (known === -1) throw TypeError("Circular native record " + name);
    if (known !== undefined) return known;
    depths.set(name, -1);
    let height = 1;
    for (const type of Object.values(result[name])) {
      const ref = item(required(type));
      if (!scalar(ref)) height = Math.max(height, 1 + depth(ref));
    }
    if (height > 8) throw TypeError("Native records support up to eight levels");
    depths.set(name, height);
    return height;
  }
  for (const name of Object.keys(result)) depth(name);
  return Object.freeze(result);
}

const invalid = (type: string, path: string): never => {
  throw TypeError("expected " + type + " for " + path);
};

/** Build the exact JSON-safe value from the declaration. A sparse array,
 * extra field, getter-backed object or inherited toJSON cannot silently
 * change what was validated before a message crosses the bridge. */
export function checkedValue(records: Records | undefined, type: string, value: unknown, path: string,
                             budget: { remaining: number; characters?: number } = { remaining: 65_536 }): unknown {
  if (--budget.remaining < 0) throw RangeError("Native value exceeds 65,536 fields and items");
  switch (type) {
    case "integer": return Number.isSafeInteger(value) ? value : invalid(type, path);
    case "number": return Number.isFinite(value) ? value : invalid(type, path);
    case "string":
      if (typeof value !== "string" || !value.isWellFormed()) return invalid(type, path);
      // Bound repeated strings before JSON.stringify expands an array.
      budget.characters = (budget.characters ?? 4 * 1024 * 1024) - value.length;
      if (budget.characters < 0) throw RangeError("Native value exceeds 4 MiB");
      return value;
    case "boolean": return typeof value === "boolean" ? value : invalid(type, path);
    case "void": return value == null ? undefined : invalid(type, path);
  }
  if (type.endsWith("[]")) {
    if (!Array.isArray(value)) return invalid(type, path);
    const length = value.length;
    if (length > 4096) throw RangeError(path + " exceeds 4,096 array entries");
    const copy = new Array(length), atom = item(type);
    for (let i = 0; i < length; i++) {
      if (!Object.hasOwn(value, i)) return invalid(atom, path + "[" + i + "]");
      copy[i] = checkedValue(records, atom, value[i], path + "[" + i + "]", budget);
    }
    return copy;
  }
  if (!records || !Object.hasOwn(records, type) || !map(value)) return invalid(type, path);
  const fields = records[type], input = value as Record<string, unknown>;
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(input))
    if (!Object.hasOwn(fields, key)) throw TypeError("Unknown field " + path + "." + key);
  for (const [key, field] of Object.entries(fields)) {
    const data = Object.hasOwn(input, key) ? input[key] : undefined;
    if (field.endsWith("?") && data === undefined) continue;
    copy[key] = checkedValue(records, required(field), data, path + "." + key, budget);
  }
  return copy;
}
