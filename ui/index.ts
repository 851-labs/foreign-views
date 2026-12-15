import { CString, dlopen, JSCallback, type Pointer } from "bun:ffi";
import { resolve } from "node:path";
import { describe, type View, type WindowOptions } from "./views";
export * from "./views";

export function runWindow(options: WindowOptions, body: () => View) {
  const path = import.meta.dir.startsWith("/$bunfs/")
    ? resolve(process.execPath, "../../Frameworks/libGlassNative.dylib")
    : resolve(import.meta.dir, "../native/.build/debug/libGlassNative.dylib");
  const lib = dlopen(path, {
    ui_open: { args: ["ptr", "function"], returns: "i32" },
    ui_render: { args: ["ptr"], returns: "i32" },
    ui_step: { args: [], returns: "i32" },
    ui_close: { args: [], returns: "void" },
  });
  const native = lib.symbols;
  const encode = (value: object) => Buffer.from(JSON.stringify(value) + "\0");
  let current = describe(body());
  let dirty = false;
  let stopped = false;

  // Swift calls this on Bun's main thread. Don't reconcile while SwiftUI is
  // handling a binding setter. Flush the new tree after ui_step returns.
  const callback = new JSCallback((message: Pointer) => {
    try {
      current.dispatch(JSON.parse(new CString(message).toString()));
      dirty = true;
    } catch (error) { console.error("UI event failed", error); }
  }, { args: ["ptr"], returns: "void" });

  if (!native.ui_open(encode({ ...options, root: current.tree }), callback.ptr)) {
    callback.close();
    throw Error("Failed to open native window");
  }
  const pump = setInterval(() => {
    if (!native.ui_step()) return close();
    if (!dirty) return;
    dirty = false;
    const next = describe(body());
    if (!native.ui_render(encode(next.tree))) throw Error("Invalid native view tree");
    current = next;
  }, 8);

  function close() {
    if (stopped) return;
    stopped = true;
    clearInterval(pump);
    native.ui_close();
    callback.close();
    process.exit(0);
  }
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
  return { refresh() { dirty = true; }, close };
}
