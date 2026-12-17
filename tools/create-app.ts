import { lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { nativePackage, nativeSources } from "../packages/core/src/native-paths";
import { starter, type Adapter } from "./starter";

const sdk = resolve(import.meta.dir, "..");
const vendor = "vendor/foreign-views";
const base = await Bun.file(resolve(sdk, "package.json")).json();
const versions: Record<string, string> = { ...base.dependencies, ...base.devDependencies };
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

function manifest(name: string, adapter: Adapter, workspaces: string[], swiftui: boolean) {
  const ts = adapter === "appkit";
  const dependencies: Record<string, string> = {};
  const devDependencies: Record<string, string> = {};
  for (const key of workspaces) dependencies["@foreign-views/" + key] = "workspace:*";
  for (const key of ["typescript", "@types/bun"]) devDependencies[key] = versions[key];
  if (!ts) devDependencies["@babel/core"] = versions["@babel/core"];
  if (adapter === "react") {
    dependencies.react = versions.react;
    for (const key of ["@types/react", "react-refresh"]) devDependencies[key] = versions[key];
  }
  if (adapter === "solid") {
    dependencies["solid-js"] = versions["solid-js"];
    for (const key of ["babel-preset-solid", "solid-refresh", "@babel/plugin-transform-typescript"])
      devDependencies[key] = versions[key];
  }
  return {
    name: name.toLowerCase(), private: true, type: "module",
    scripts: {
      dev: (swiftui ? "" : "swift build --package-path " + vendor + "/" + nativePackage + " && ") +
        "bun " + vendor + "/tools/dev.ts src/" + (ts ? "App.ts" : "App.tsx"),
      modules: "bun " + vendor + "/tools/modules.ts ./",
      swiftui: "bun " + vendor + "/tools/swiftui.ts",
      appkit: "bun " + vendor + "/tools/appkit.ts",
      embed: "bun " + vendor + "/tools/embed.ts",
      check: "tsc --noEmit && bun test ./tests",
      build: "bun " + vendor + "/tools/build.ts --project . --dist" + (adapter === "solid" ? " --solid" : ""),
    },
    workspaces: workspaces.map(key => vendor + "/packages/" + key), dependencies, devDependencies,
  };
}

// Copy only SDK sources into a project. No dependency cache, other apps,
// absolute symlinks, Git history or native build products move with it.
async function collect(adapter: Adapter, name: string, swiftui: boolean) {
  const packages = ["core", "appkit", "swiftui", "metal"];
  if (adapter !== "appkit") packages.push(adapter);
  const files = new Map<string, string>(Object.entries(starter(adapter, name, swiftui)));
  files.set("package.json", json(manifest(name, adapter, packages, swiftui)));
  files.set("tsconfig.json", json({
    compilerOptions: {
      target: "ESNext", lib: ["ESNext"], module: "Preserve", moduleResolution: "Bundler",
      jsx: "react-jsx", strict: true, noEmit: true, skipLibCheck: true, types: ["bun"],
      allowImportingTsExtensions: true, allowArbitraryExtensions: true, verbatimModuleSyntax: true,
      ...(adapter === "solid" ? { jsxImportSource: "@foreign-views/solid" } : {}),
    },
    include: ["**/*.ts", "**/*.tsx"],
    files: ["core/src/toolchain", ...(adapter === "react" ? ["react/src/external"] : [])]
      .map(path => vendor + "/packages/" + path + ".d.ts"),
    exclude: ["vendor", "node_modules", "dist"],
  }));

  async function include(path: string) {
    const full = join(sdk, path);
    if (!(await lstat(full)).isFile()) throw Error("Expected a regular SDK source file at " + path);
    files.set(vendor + "/" + path, await readFile(full, "utf8"));
  }
  async function sources(path: string, accepts: RegExp) {
    for (const file of await readdir(join(sdk, path), { withFileTypes: true })) {
      if (file.name.startsWith(".") || ["tests", "node_modules"].includes(file.name)) continue;
      const child = path + "/" + file.name;
      if (file.isDirectory()) await sources(child, accepts);
      else if (accepts.test(file.name)) await include(child);
    }
  }
  for (const p of packages) {
    await include("packages/" + p + "/package.json");
    await sources("packages/" + p + "/src", /\.tsx?$/);
  }
  // Only SwiftPM consumes the native package in a starter. The private Bun
  // workspace scripts and Swift test targets belong to the SDK checkout.
  await sources(nativeSources, /\.swift$/);
  const swiftManifest = nativePackage + "/Package.swift";
  const manifestSource = await readFile(join(sdk, swiftManifest), "utf8");
  files.set(vendor + "/" + swiftManifest, manifestSource.replace(/^ +\.testTarget\(.*\n/gm, ""));
  for (const path of ["LICENSE", "Info.plist", "tools/build.ts", "tools/bundle.ts", "tools/release.ts", "tools/dev.ts", "tools/Icons.swift",
                      "tools/sdk/catalog.ts", "tools/sdk/catalog.js", "tools/sdk/catalog.html",
                      "tools/appkit/selection.ts", "tools/appkit/catalog.html", "tools/appkit/catalog.js", "tools/appkit/catalog.css",
                      "tools/appkit.ts", "tools/appkit/compiler.ts", "tools/appkit/properties.ts",
                      "tools/sdk/compiler.ts", "tools/sdk/symbols.ts", "tools/swiftui.ts", "tools/swiftui/compiler.ts", "tools/swiftui/signatures.ts",
                      "tools/swiftui/examples.ts", "tools/swiftui/catalog.html", "tools/swiftui/catalog.js",
                      "tools/schema.ts", "tools/native-features.ts", "tools/panel-host.ts", "tools/modules.ts", "tools/project.ts", "tools/targets.ts", "tools/embed.ts"]) await include(path);
  if (adapter === "react") await include("tools/refresh.ts");
  return files;
}

export async function createProject(path: string, adapter: Adapter, { swiftui = false } = {}) {
  if (!["appkit", "react", "solid"].includes(adapter)) throw Error("Expected appkit, react or solid");
  const dir = resolve(path);
  const name = basename(dir);
  if (!/^[A-Za-z][A-Za-z0-9-]{0,79}$/.test(name))
    throw Error("Choose a name starting with a letter and containing up to 80 letters, digits or hyphens");
  const files = await collect(adapter, name, swiftui);
  await mkdir(dirname(dir), { recursive: true });
  try { await mkdir(dir); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw Error("Directory already exists at " + dir);
    throw error;
  }
  for (const [path, source] of files) {
    const output = join(dir, path);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, source, { flag: "wx" });
  }
  return dir;
}

if (import.meta.main) {
  const [folder, ...options] = process.argv.slice(2);
  const [choice = "--appkit", ...extra] = options.filter(arg => arg !== "--swiftui");
  const usage = "bun run create-app <new-directory> [--appkit | --react | --solid] [--swiftui]";
  if (folder === "--help") console.log(usage);
  else {
    if (!folder || folder.startsWith("-") || extra.length || new Set(options).size !== options.length ||
        !/^--(appkit|react|solid)$/.test(choice)) throw Error(usage);
    const dir = await createProject(folder, choice.slice(2) as Adapter, { swiftui: options.includes("--swiftui") });
    console.log("Created", dir, "\n\ncd '" + dir.replaceAll("'", "'\\''") + "'\nbun install\nbun run check\nbun run dev");
  }
}
