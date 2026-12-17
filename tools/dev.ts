import { dirname, join, resolve } from "node:path";
import { launch, startHotSession } from "@foreign-views/core";
import { projectDirectory, sourceDirectory } from "./project";

async function demoEntry(name: string) {
  const src = sourceDirectory(resolve("apps", name));
  const appkit = join(src, "App.ts");
  return await Bun.file(appkit).exists() ? appkit : join(src, "App.tsx");
}

const args = process.argv.slice(2);
const name = args.find(arg => !arg.startsWith("-")) ?? (args.includes("--solid") ? "pulse-solid" : "pulse");
const entry = /\.tsx?$/.test(name) ? resolve(name) : await demoEntry(name);
const file = Bun.file(entry);
if (!(await file.exists())) throw Error("Missing entry " + entry);
if (Bun.isMainThread) {
  const { buildModules } = await import("./modules");
  const library = await buildModules(projectDirectory(entry), "debug");
  if (library) {
    process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY = library;
    // During development Bun owns the process. Resolve SwiftPM resources
    // beside the host library until the app has its own Resources directory.
    process.env.PACKAGE_RESOURCE_BUNDLE_PATH = dirname(library);
  }
}
await launch(async () => {
  startHotSession();
  if (name === "inspector") delete process.env.FOREIGN_VIEWS_INSPECT;
  else if (args.includes("--inspect") || args.includes("--inspect-sources")) {
    process.env.FOREIGN_VIEWS_INSPECT = "1";
    if (args.includes("--inspect-sources")) process.env.FOREIGN_VIEWS_INSPECT_SOURCES = "1";
  }
  if (entry.endsWith(".ts")) {
    const { devAppKit } = await import("@foreign-views/appkit/dev");
    return devAppKit(entry);
  }
  const solid = args.includes("--solid") || name === "pulse-solid" ||
    /@jsxImportSource\s+(?:solid-js|@foreign-views\/solid)\b/.test(await file.slice(0, 1024).text());
  if (solid) {
    const { devSolid } = await import("@foreign-views/solid/dev");
    return devSolid(entry);
  }
  // Install the Fast Refresh hook before importing the reconciler.
  const { watchApp } = await import("./refresh");
  const { createElement } = await import("react");
  const { openWindow } = await import("@foreign-views/react");
  let app: ReturnType<typeof openWindow> | undefined;
  return watchApp(entry, mod => {
    app ??= openWindow(mod.windowOptions);
    app.render(createElement(mod.default));
  }, error => {
    if (app) app.report(error);
    else if (error) console.error(error);
  });
});
