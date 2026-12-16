/** JavaScriptCore supplies ECMAScript typed arrays but no TextEncoder.
 * Match its encodeInto contract, including partial writes and lone surrogates. */
export class UTF8Encoder {
  readonly encoding = "utf-8";
  encode(input = "") {
    const output = new Uint8Array(input.length * 3);
    return output.subarray(0, this.encodeInto(input, output).written);
  }

  encodeInto(source: string, bytes: Uint8Array) {
    let read = 0, written = 0;
    while (read < source.length) {
      let point = source.codePointAt(read)!;
      if (point >= 0xd800 && point <= 0xdfff) point = 0xfffd;
      const size = point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
      if (written + size > bytes.length) break;
      if (size === 1) bytes[written++] = point;
      else {
        bytes[written++] = (size === 2 ? 0xc0 : size === 3 ? 0xe0 : 0xf0) | point >> ((size-1)*6);
        for (let n = size - 2; n >= 0; n--) bytes[written++] = 0x80 | (point >> (n*6) & 63);
      }
      read += point > 0xffff ? 2 : 1;
    }
    return { read, written };
  }
}
