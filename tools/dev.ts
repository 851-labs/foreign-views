import { resolve } from "node:path";
import { launch, startHotSession } from "@glasswave/core";

await launch(async () => {
  startHotSession();
  const args = process.argv.slice(2);
  const name = args.find(arg => !arg.startsWith("-")) ?? (args.includes("--solid") ? "pulse-solid" : "pulse");
  const entry = resolve(name.endsWith(".tsx") ? name : `apps/${name}/App.tsx`);
  const file = Bun.file(entry);
  if (!(await file.exists())) throw Error("Missing entry " + entry);
  if (name === "inspector") delete process.env.GLASSWAVE_INSPECT;
  else if (args.includes("--inspect")) process.env.GLASSWAVE_INSPECT = "1";
  const solid = args.includes("--solid") || name === "pulse-solid" ||
    /@jsxImportSource\s+(?:solid-js|@glasswave\/solid)\b/.test(await file.slice(0, 1024).text());
  if (solid) {
    const { devSolid } = await import("@glasswave/solid/dev");
    return devSolid(entry);
  }
  // Install the Fast Refresh hook before importing the reconciler.
  const { watchApp } = await import("./refresh");
  const { createElement } = await import("react");
  const { openWindow } = await import("@glasswave/react");
  let app: ReturnType<typeof openWindow> | undefined;
  return watchApp(entry, mod => {
    app ??= openWindow(mod.windowOptions);
    app.render(createElement(mod.default));
  }, error => {
    if (app) app.report(error);
    else if (error) console.error(error);
  });
});
