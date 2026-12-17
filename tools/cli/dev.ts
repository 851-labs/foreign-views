import { dirname, join, resolve } from "node:path";
import { nativePackage } from "../../packages/core/src/native-paths";
import { hasDemos, projectDirectory, requireDemo, sdkRoot, sourceDirectory, usageError } from "./project";
import { demoHelp } from "./targets";

async function demoEntry(name: string) {
  requireDemo(name, "dev");
  if (name === "swatchbook") usageError("Swatchbook is a Swift app. Use bun run start swatchbook.");
  const src = sourceDirectory(join(sdkRoot, "apps", name));
  const appkit = join(src, "App.ts");
  return await Bun.file(appkit).exists() ? appkit : join(src, "App.tsx");
}

const args = process.argv.slice(2);
if (args.includes("--list") || args.includes("--help") || args.includes("-h")) {
  console.log(demoHelp("dev", args.includes("--list"), hasDemos()));
  process.exit(0);
}
const names = args.filter(arg => !arg.startsWith("-"));
const unknown = args.find(arg => arg.startsWith("-") && !["--solid", "--inspect", "--inspect-sources"].includes(arg));
if (unknown) usageError("Unknown dev option " + unknown + ". Run bun run dev --help for usage.");
if (names.length > 1) usageError("Choose one demo or entry file. Run bun run dev --help for usage.");
const name = names[0] ?? (args.includes("--solid") ? "pulse-solid" : "pulse");
const entry = /\.tsx?$/.test(name) ? resolve(name) : await demoEntry(name);
const file = Bun.file(entry);
if (!(await file.exists())) usageError("Missing entry " + entry);
if (Bun.isMainThread) {
  const { buildModules } = await import("./modules");
  const library = await buildModules(projectDirectory(entry), "debug");
  if (library) {
    process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY = library;
    // During development Bun owns the process. Resolve SwiftPM resources
    // beside the host library until the app has its own Resources directory.
    process.env.PACKAGE_RESOURCE_BUNDLE_PATH = dirname(library);
  } else {
    // A verification suite can build the same SDK once for several windows.
    const path = join(sdkRoot, nativePackage);
    if (process.env.FV_NATIVE_DEBUG_BUILT !== path)
      await Bun.$`swift build --package-path ${path}`;
  }
}
const { launch, startHotSession } = await import("@foreign-views/core");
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
