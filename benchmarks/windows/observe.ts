// This file is imported only by benchmark executables. The worker has no
// window and must never try to install an AppKit observer.
import { dlopen } from "bun:ffi";
import { resolve } from "node:path";

if (Bun.isMainThread) {
  const path = resolve(process.execPath, "../../Frameworks/libWindowProbe.dylib");
  const observer = dlopen(path,{ fv_observe_window: {args:[], returns:"void"} });
  observer.symbols.fv_observe_window();
}
