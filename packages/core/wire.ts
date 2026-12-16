import { type Props, type Kind, fieldID, fields, kinds, schema, version } from "./schema";

// A single borrowed buffer per commit. Strings are length-prefixed UTF-8,
// and numbers are little endian. The property ID also determines its type.
const utf8 = new TextEncoder();
const kindID = new Map(kinds.map((k,i) => [k, i]));
const sameValue = (a: unknown, b: unknown) => {
  if (a === b) return true;
  if ((!Array.isArray(a) && !(a instanceof Float32Array) && !(a instanceof Uint8Array)) ||
      (!Array.isArray(b) && !(b instanceof Float32Array) && !(b instanceof Uint8Array)) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
const limit = 64 * 1024 * 1024;
export class Packet {
  private bytes = new Uint8Array(4096);
  private data = new DataView(this.bytes.buffer);
  private pos = 8;
  commands = 0;
  properties = 0;

  reset() {
    this.pos = 8;
    this.commands = this.properties = 0;
  }
  private ensure(n: number) {
    if (this.pos + n <= this.bytes.length) return;
    if (n + this.pos > limit) throw RangeError("Native commit exceeds 64 MiB");
    const next = new Uint8Array(Math.min(limit, Math.max(this.bytes.length * 2, this.pos + n)));
    next.set(this.bytes);
    this.bytes = next;
    this.data = new DataView(next.buffer);
  }
  private u8(x: number) { this.ensure(1); this.bytes[this.pos++] = x; }
  private u32(x: number) {
    this.ensure(4); this.data.setUint32(this.pos, x, true); this.pos += 4;
  }
  private string(value: string) {
    if (typeof value !== "string") throw TypeError("Expected a string property");
    this.ensure(value.length * 3 + 4);
    const { written } = utf8.encodeInto(value, this.bytes.subarray(this.pos + 4));
    this.u32(written);
    this.pos += written;
  }

  private property(key: string, value: unknown) {
    const id = fieldID.get(key);
    if (id === undefined) throw TypeError("Unknown native prop " + key);
    this.properties++;
    if (value == null) return this.u8(id | 128);
    this.u8(id);
    const type = schema[fields[id]];
    switch (type) {
      case "bool":
        if (typeof value !== "boolean") throw TypeError("Invalid boolean for " + key);
        return this.u8(value ? 1 : 0);
      case "string": return this.string(value as string);
      case "int": {
        if (!Number.isInteger(value) || (value as number) < -2147483648 || (value as number) > 2147483647)
          throw TypeError("Invalid integer for " + key);
        return this.u32(value as number);
      }
      case "bytes": {
        if (!(value instanceof Uint8Array)) throw TypeError("Expected Uint8Array for " + key);
        this.u32(value.length);
        this.ensure(value.length);
        this.bytes.set(value, this.pos);
        this.pos += value.length;
        return;
      }
      case "colors":
      case "floats": {
        const array = value as ArrayLike<number>;
        this.u32(array.length);
        this.ensure(array.length * 4);
        for (let i = 0; i < array.length; i++) {
          const x = array[i];
          if (type === "colors") {
            if (!Number.isInteger(x) || x < 0 || x > 0xffffff) throw TypeError("Expected RGB color");
            this.data.setUint32(this.pos, x, true);
          } else {
            if (!Number.isFinite(Math.fround(x))) throw TypeError("Invalid number in " + key);
            this.data.setFloat32(this.pos, x, true);
          }
          this.pos += 4;
        }
        return;
      }
      default: {
        const x = type === "glass" && value === "capsule" ? -1 : value;
        if (typeof x !== "number" || !Number.isFinite(x)) throw TypeError("Invalid number for " + key);
        this.ensure(8); this.data.setFloat64(this.pos, x, true); this.pos += 8;
      }
    }
  }

  create(id: number, kind: Kind, props: Props, children: readonly number[]) {
    const code = kindID.get(kind);
    if (!code) throw TypeError("Unsupported view kind " + kind);
    this.u8(1); this.u32(id); this.u8(code);
    const countAt = this.pos;
    this.u8(0);
    let count = 0;
    for (const name in props) {
      if (props[name] == null) continue;
      this.property(name, props[name]);
      count++;
    }
    this.bytes[countAt] = count;
    this.u32(children.length);
    for (const child of children) this.u32(child);
    this.commands++;
  }

  patch(id: number, prev: Props, next: Props) {
    const start = this.pos;
    this.u8(2); this.u32(id); this.u8(0);
    let count = 0;
    for (const name in next) {
      if (sameValue(prev[name], next[name])) continue;
      this.property(name, next[name]);
      count++;
    }
    for (const name in prev) {
      if (prev[name] == null || Object.hasOwn(next, name)) continue;
      this.property(name, null);
      count++;
    }
    if (!count) { this.pos = start; return; }
    this.bytes[start + 5] = count;
    this.commands++;
  }

  invoke(id: number, payload: string) {
    this.u8(4); this.u32(id); this.string(payload);
    this.commands++;
  }

  service(id: number, request?: { name: string; contract: string; payload: string }) {
    if (this.commands) throw Error("Service calls need their own packet");
    this.u8(request ? 5 : 6);
    this.u32(id);
    if (request) {
      this.string(request.name);
      this.string(request.contract);
      const start = this.pos;
      if (request.payload.length > 262_144) throw RangeError("Service payload exceeds 256 KiB");
      this.string(request.payload);
      if (this.pos - start - 4 > 262_144) throw RangeError("Service payload exceeds 256 KiB");
    }
    this.commands++;
  }

  // Transmit the smallest single contiguous edit. Reorders reuse existing IDs.
  splice(parent: number, prev: readonly number[], next: readonly number[]) {
    let start = 0, a = prev.length, b = next.length;
    while (start < a && start < b && prev[start] === next[start]) start++;
    if (start === a && start === b) return;
    while (a > start && b > start && prev[a - 1] === next[b - 1]) { a--; b--; }
    this.u8(3); this.u32(parent); this.u32(start); this.u32(a - start); this.u32(b - start);
    for (let i = start; i < b; i++) this.u32(next[i]);
    this.commands++;
  }

  // Valid until the next reset. The receiver consumes this synchronously.
  finish() {
    this.data.setUint32(0, version, true);
    this.data.setUint32(4, this.commands, true);
    return this.bytes.subarray(0, this.pos);
  }
}
