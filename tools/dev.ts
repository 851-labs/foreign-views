import { watchApp } from "./refresh";
import { createElement } from "react";
import { resolve } from "node:path";
import type { openWindow } from "../sdk";

// Install the Fast Refresh hook before importing the reconciler.
const sdk = await import("glasswave");
const name = process.argv[2] ?? "glasswave";
const entry = resolve(name.endsWith(".tsx") ? name : `apps/${name}/App.tsx`);
if (!(await Bun.file(entry).exists())) throw Error("Missing entry " + entry);
let app: ReturnType<typeof openWindow> | undefined;
watchApp(entry, mod => {
  app ??= sdk.openWindow(mod.windowOptions);
  app.render(createElement(mod.default));
}, error => {
  if (app) app.report(error);
  else if (error) console.error(error);
});
