import { dlopen, JSCallback } from "bun:ffi";
import { resolve } from "node:path";

const isCompiled = import.meta.dir.startsWith("/$bunfs/");
const path = isCompiled
  ? resolve(process.execPath, "../../Frameworks/libGlassNative.dylib")
  : resolve(import.meta.dir, "native/.build/debug/libGlassNative.dylib");

const lib = dlopen(path, {
  glass_open: { args: ["function"], returns: "void" },
  glass_step: { args: [], returns: "i32" },
  glass_tick: { args: ["i32"], returns: "void" },
  glass_close: { args: [], returns: "void" },
});
const ui = lib.symbols;

// SwiftUI buttons call into Bun on the same thread that is pumping events.
let count = 0;
const counter = new JSCallback((delta: number) => count += delta, {
  args: ["i32"], returns: "i32",
});
ui.glass_open(counter.ptr);

let tick = 0;
const clock = setInterval(() => ui.glass_tick(++tick), 1000);
const pump = setInterval(() => {
  if (!ui.glass_step()) stop();
}, 8);

function stop() {
  clearInterval(pump);
  clearInterval(clock);
  ui.glass_close();
  counter.close();
  // Swift types stay registered in the Objective-C runtime until process exit.
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
