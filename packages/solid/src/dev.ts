import { openRuntime } from "@foreign-views/core";
import { createComponent, createRoot, openWindow, type View } from "./index";
import { compileSolid } from "./compiler";
import { validate, watchSolid } from "../tools/refresh";

/** Launch a Solid App.tsx directly, with no file watcher. */
export async function runSolid(entry: string) {
  const { app } = await compileSolid(entry);
  validate(app);
  const window = openWindow(app.windowOptions);
  window.render(() => createComponent(app.default, {}));
  return window;
}

/** Open one native window and keep it through edits. Returns the watcher cleanup. */
export function devSolid(entry: string) {
  let window: ReturnType<typeof openWindow> | undefined;
  return watchSolid(entry, (app, onError) => {
    window ??= openRuntime<View>(app.windowOptions, submit => createRoot(submit, onError), "solid");
    window.render(() => createComponent(app.default, {}));
  }, error => {
    if (window) window.report(error);
    else if (error) console.error(error);
  });
}
