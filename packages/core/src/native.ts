import { dlopen, JSCallback, toArrayBuffer, type Pointer } from "bun:ffi";
import { resolve } from "node:path";
import { nativeDebug } from "./native-paths";
import type { WindowOptions } from "./components";
import type { Input } from "./tree";
import { version } from "./schema";
import { requireNativeViews, type NativeCapability } from "./modules";

/** A packaged app always uses its own signed framework. Only development
 * builds can select a different library for app-owned native modules. */
export function libraryPath(directory: string, executable: string, development?: string) {
  const name = "libForeignViewsNative.dylib";
  if (directory.startsWith("/$bunfs/")) return resolve(executable, "../../Frameworks", name);
  return development ?? resolve(directory, "../../..", nativeDebug, name);
}

// Keep the FFI module out of the headless renderer and the Fast Refresh bundle.
// A development process creates exactly one native window and one callback.
export function openLibrary() {
  const path = libraryPath(import.meta.dir, process.execPath, process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY);
  const lib = dlopen(path, {
    ui_version: { args: [], returns: "u32" },
    ui_modules: { args: ["ptr", "u32"], returns: "i32" },
    ui_geometry: { args: ["i32","u32","f64","f64","ptr"], returns: "i32" },
    ui_open: { args: ["ptr", "function"], returns: "i32" },
    ui_apply: { args: ["ptr", "u32"], returns: "i32" },
    ui_wait: { args: ["u32"], returns: "i32" },
    ui_wake_fd: { args: [], returns: "i32" },
    ui_request_close: { args: [], returns: "i32" },
    ui_step: { args: [], returns: "i32" },
    ui_report: { args: ["ptr"], returns: "void" },
    ui_direct_quit: { args: ["function"], returns: "void" },
    ui_close: { args: [], returns: "void" },
  });
  const ui = lib.symbols;
  if (ui.ui_version() !== version) throw Error("Foreign Views ABI mismatch. Rebuild the native library.");
  return lib;
}

export function capabilities(ui = openLibrary().symbols): NativeCapability[] {
  const count = ui.ui_modules(null, 0);
  if (count <= 0 || count > 4 * 1024 * 1024) throw Error("Could not read the linked native modules");
  const bytes = Buffer.alloc(count);
  if (ui.ui_modules(bytes, count) !== count) throw Error("Invalid native component manifest");
  return JSON.parse(bytes.toString("utf8"));
}

export function openNative({ requires, ...options }: WindowOptions, inspect: boolean) {
  const ui = openLibrary().symbols;
  if (requires?.length) requireNativeViews(requires, capabilities(ui));
  const config = Buffer.from(JSON.stringify({ ...options, inspect }) + "\0");
  const queue: Input[] = [];
  let directQuit: JSCallback | undefined;
  const utf8 = new TextDecoder();
  // Do not reenter Swift while it's applying a binding. Copy the borrowed
  // UTF-8 now and run handlers after the AppKit event batch returns.
  const callback = new JSCallback((id: number, event: number, number: number, second: number, ptr: Pointer | null, n: number) => {
    const text = ptr && n ? utf8.decode(toArrayBuffer(ptr, 0, n)) : "";
    queue.push({ id, event, number, second, text });
  }, { args: ["u32", "u32", "f64", "f64", "ptr", "u32"], returns: "void" });
  if (!ui.ui_open(config, callback.ptr)) {
    callback.close();
    throw Error("Failed to open native window");
  }
  return {
    geometry(target: number | { x: number; y: number }) {
      if (!inspect) return;
      const result = new Float64Array(5);
      const ok = typeof target === "number"
        ? ui.ui_geometry(0, target, 0, 0, result)
        : ui.ui_geometry(1, 0, target.x, target.y, result);
      if (!ok) return;
      const [id, x, y, width, height] = result;
      return { id, bounds: { x, y, width, height } };
    },
    submit(packet: Uint8Array) {
      if (!ui.ui_apply(packet, packet.byteLength)) {
        if (packet[8] === 5 || packet[8] === 6)
          throw Error("Swift rejected a service call. Check the linked service interface and outstanding request count.");
        throw Error("Swift rejected a view update. Check the wire schema.");
      }
    },
    beforeDirectQuit(unmount: () => void) {
      if (!Bun.isMainThread) return;
      directQuit = new JSCallback(unmount, { args: [], returns: "void" });
      ui.ui_direct_quit(directQuit.ptr);
    },
    wait(ms: number) { return !!ui.ui_wait(ms); },
    wakeFD() { return ui.ui_wake_fd(); },
    step() { return !!ui.ui_step(); },
    events() { return queue.length ? queue.splice(0) : undefined; },
    report(message: string) { ui.ui_report(Buffer.from(message.slice(0, 2600) + "\0")); },
    close() {
      ui.ui_close();
      directQuit?.close();
      callback.close();
      // Swift class metadata stays registered until the process exits.
    },
  };
}
