import { expect, test } from "bun:test";
import { Packet } from "../src/wire";

test("integer patches preserve signed 32-bit endpoints and reject truncation or overflow", () => {
  const packet = new Packet();
  function encode(focusToken: number) {
    packet.reset();
    packet.patch(1, {}, { focusToken });
    const bytes = packet.finish();
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getInt32(bytes.byteLength - 4, true);
  }
  for (const value of [-2147483649, 1.5, 2147483648])
    expect(() => encode(value)).toThrow("Invalid integer for focusToken");
  for (const value of [-2147483648, 0, 2147483647]) expect(encode(value)).toBe(value);
});
