import { spyOn } from "bun:test";
import * as ffi from "bun:ffi";
import { version } from "../src/schema";
import type { openLibrary } from "../src/native";
import type { Input } from "../src/tree";

export function settings(changes: Record<string, string | undefined>) {
  const saved = Object.fromEntries(Object.keys(changes).map(key => [key, process.env[key]]));
  function apply(values: typeof changes) {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  apply(changes);
  return { [Symbol.dispose]() { apply(saved); } };
}

/** Link the real FFI signatures to in-process C-callable functions. Pointers,
 * null terminators and callback lifetimes cross Bun's ABI in both directions. */
export function transport() {
  const path = "/foreign-views-test/transport.dylib";
  const manifest = Buffer.from(JSON.stringify([{ name: "test.button@1", kind: "appkit", children: false }]));
  const host = {
    version, manifest, count: manifest.byteLength, accept: true, running: true,
    options: [] as string[], packets: [] as Uint8Array[], reports: [] as string[],
    geometry: [] as number[][], waits: [] as number[], closes: 0, requests: 0,
    input: null as ffi.Pointer | null, quit: null as ffi.Pointer | null,
    emit({ id, event, number, second = 0, text }: Input) {
      const bytes = Buffer.from(text);
      const send = ffi.CFunction({ ptr: host.input!, args: ["u32", "u32", "f64", "f64", "ptr", "u32"], returns: "void" });
      try { send(id, event, number, second, bytes.length ? bytes : null, bytes.length); }
      finally { bytes.fill(0); send.close(); }
    },
    terminate() {
      const quit = ffi.CFunction({ ptr: host.quit!, args: [], returns: "void" });
      try { quit(); } finally { quit.close(); }
    },
  };
  const symbols = {
    ui_version: () => host.version,
    ui_modules(ptr: ffi.Pointer | null, size: number) {
      if (!ptr) return host.count;
      if (size !== host.manifest.byteLength) return -1;
      new Uint8Array(ffi.toArrayBuffer(ptr, 0, size)).set(host.manifest);
      return size;
    },
    ui_open(config: ffi.Pointer, callback: ffi.Pointer) {
      host.options.push(new ffi.CString(config).toString());
      if (!host.accept) return 0;
      host.input = callback;
      return 1;
    },
    ui_geometry(mode: number, id: number, x: number, y: number, output: ffi.Pointer) {
      host.geometry.push([mode, id, x, y]);
      if (id === 99) return 0;
      new Float64Array(ffi.toArrayBuffer(output, 0, 40)).set([id || 7, 4.5, 5, 40, 25]);
      return 1;
    },
    ui_apply(ptr: ffi.Pointer, size: number) {
      host.packets.push(new Uint8Array(ffi.toArrayBuffer(ptr, 0, size)).slice());
      return Number(host.accept);
    },
    ui_step: () => Number(host.running),
    ui_wait(ms: number) { host.waits.push(ms); return Number(host.running); },
    ui_wake_fd: () => 27,
    ui_request_close() { host.requests++; return Number(host.running); },
    ui_direct_quit(ptr: ffi.Pointer) { host.quit = ptr; },
    ui_report(ptr: ffi.Pointer) { host.reports.push(new ffi.CString(ptr).toString()); },
    ui_close() { host.closes++; host.input = host.quit = null; },
  } satisfies Record<keyof ReturnType<typeof openLibrary>["symbols"], Function>;
  const resources: { close(): void }[] = [];
  const original = ffi.dlopen;
  const load: typeof ffi.dlopen = (file, signatures) => {
    if (file !== path) return original(file, signatures);
    const linked = Object.entries(signatures).map(([name, signature]) => {
      const callback = new ffi.JSCallback(symbols[name as keyof typeof symbols], signature);
      resources.push(callback);
      return [name, { ...signature, ptr: callback.ptr }];
    });
    const library = ffi.linkSymbols(Object.fromEntries(linked) as typeof signatures);
    resources.push(library);
    return library;
  };
  const intercept = spyOn(ffi, "dlopen").mockImplementation(load);
  const env = settings({ FOREIGN_VIEWS_DEVELOPMENT_LIBRARY: path });
  return Object.assign(host, {
    [Symbol.dispose]() {
      intercept.mockRestore();
      env[Symbol.dispose]();
      for (const resource of resources.reverse()) resource.close();
    },
  });
}
