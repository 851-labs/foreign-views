import { fields, schema, version } from "../schema";
import type { Change } from "./protocol";

// Read only command headers and field IDs from the *accepted* packet. Skip
// values (including embedded textures) without decoding or keeping the buffer.
// This is bounded even on the first commit of a very large tree.
export function changes(packet: Uint8Array): Change[] {
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
  let at = 0;
  const byte = () => view.getUint8(at++);
  const word = () => { const x = view.getUint32(at, true); at += 4; return x; };
  const rows: Change[] = [];
  try {
    if (word() !== version) return [];
    const count = word();
    for (let i = 0; i < Math.min(count, 32); i++) {
      const op = byte(), id = word();
      if (op === 4) {
        const length = word();
        at += length; // The target and occurrence are useful. Never inspect arguments.
        rows.push({ id, op: "invoke", keys: [] });
        continue;
      }
      if (op === 3) {
        at += 8; // first child index and number removed
        const inserted = word();
        at += 4 * inserted;
        rows.push({ id, op: "splice", keys: [] });
        continue;
      }
      if (op !== 1 && op !== 2) return [];
      if (op === 1) byte(); // kind
      const n = byte(), keys: string[] = [];
      for (let j = 0; j < n; j++) {
        const code = byte();
        const key = fields[code & 127];
        if (!key) return [];
        keys.push(key);
        if (code & 128) continue; // clear
        switch (schema[key]) {
          case "bool": at++; break;
          case "int": at += 4; break;
          case "floats": case "colors": {
            const length = word();
            at += length * 4;
            break;
          }
          case "bytes": case "string": {
            const length = word();
            at += length;
            break;
          }
          case "scalar": case "double": case "glass": at += 8; break;
        }
      }
      if (op === 1) {
        const children = word();
        at += children * 4;
      }
      rows.push({ id, op: op === 1 ? "create" : "patch", keys });
    }
    return at <= view.byteLength ? rows : [];
  } catch {
    // Instrumentation must never prevent a successful native commit.
    return [];
  }
}
