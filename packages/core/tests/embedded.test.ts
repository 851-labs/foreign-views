import { expect, test } from "bun:test";
import { UTF8Encoder } from "../src/embedded/utf8";

test("embedded UTF-8 handles partial writes, emoji, embedded nulls and invalid UTF-16", () => {
  const swift = new UTF8Encoder(), bun = new TextEncoder();
  for (const text of ["", "\0hello", "πøŸ", "€🧠ø🌼", "a\ud800", "\ud800\ud800\udfff", "\udddd\udccc"]) {
    const reference = bun.encode(text);
    expect(swift.encode(text)).toEqual(reference);
    for (let n = 0; n <= reference.length + 1; n++) {
      const a = new Uint8Array(n+2).fill(88), b = a.slice();
      expect(swift.encodeInto(text, a.subarray(1,n+1))).toEqual(bun.encodeInto(text, b.subarray(1,n+1)));
      expect(a).toEqual(b);
    }
  }
});
