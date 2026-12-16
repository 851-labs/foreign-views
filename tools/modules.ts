import { $ } from "bun";
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import {
  generateSwift, generateTypeScript, header, parseModule, type NativeModule,
} from "@foreign-views/core/generator";

const root = resolve(import.meta.dir, "..");
const appManifest = "foreign-views.json";
const generated = "foreign-views.generated.ts";
type Source = { dir: string; definition: NativeModule };

export async function loadModules(app: string): Promise<Source[]> {
  const manifest = Bun.file(join(app, appManifest));
  if (!await manifest.exists()) return [];
  const config = await manifest.json();
  if (!config || Object.keys(config).some(k => k !== "modules") || !Array.isArray(config.modules) ||
      config.modules.length === 0 || config.modules.length > 128)
    throw Error("List 1–128 module directories in " + manifest.name);
  const sources: Source[] = [];
  for (const relative of config.modules) {
    if (typeof relative !== "string" || !relative || isAbsolute(relative) || relative.includes("\0"))
      throw Error("Each module must be a relative path to an explicitly trusted local directory");
    const dir = resolve(app, relative);
    const definition = parseModule(await Bun.file(join(dir, "module.json")).json());
    for (const file of definition.sources) {
      if (!(await lstat(join(dir, file))).isFile()) throw Error("Expected a regular Swift file in " + dir);
    }
    sources.push({ dir, definition });
  }
  return sources;
}

export async function bindings(app: string, check: boolean) {
  const sources = await loadModules(app);
  if (!sources.length) return sources;
  const output = join(app, generated);
  const text = generateTypeScript(sources.map(s => s.definition));
  const old = await Bun.file(output).exists() ? await readFile(output, "utf8") : undefined;
  if (text !== old) {
    if (check) throw Error("Stale generated bindings at " + output + ". Run bun run modules " + app);
    if (old !== undefined && !old.startsWith(header)) throw Error("Refusing to overwrite handwritten file " + output);
    const temporary = output + "." + crypto.randomUUID();
    await writeFile(temporary, text);
    await rename(temporary, output);
  }
  return sources;
}

export function packageSource(names: string[]) {
  const dependencies = JSON.stringify(["ForeignViewsModules", ...names]);
  return [
    "// swift-tools-version: 6.2",
    "import PackageDescription",
    'let package = Package(name: "LinkedHost", platforms: [.macOS(.v26)],',
    '    products: [.library(name: "ForeignViewsNative", type: .dynamic, targets: ["ForeignViewsNative"])],',
    "    targets: [",
    '        .target(name: "ForeignViewsModules"),',
    ...names.map(n => '        .target(name: "' + n + '", dependencies: ["ForeignViewsModules"]),'),
    '        .target(name: "ForeignViewsNative", dependencies: ' + dependencies + "),",
    "    ])", "",
  ].join("\n");
}

function installSource(names: string[]) {
  return [header, ...names.map(n => "import " + n), "",
    "@MainActor enum LinkedModules {", "    static func install(in registry: NativeRegistry) throws {",
    ...names.map(n => "        try " + n + ".ForeignViewsBindings.install(in: registry)"),
    "    }", "}", ""].join("\n");
}

/** Each linked app gets its own SwiftPM build, separate from the stock host.
 * Every extension is a separate target with access only to the public contracts. */
export async function buildModules(app: string, configuration: "debug" | "release") {
  const sources = await bindings(app, true);
  if (!sources.length) return;
  const names = sources.map(s => s.definition.module);
  const files = new Map<string, string>();
  files.set("Package.swift", packageSource(names));
  for (const target of ["ForeignViewsNative", "ForeignViewsModules"]) {
    const path = resolve(root, "native/Sources", target);
    for (const file of (await readdir(path)).sort()) {
      if (!file.endsWith(".swift") || file === "LinkedModules.swift") continue;
      files.set(join("Sources", target, file), await readFile(join(path, file), "utf8"));
    }
  }
  files.set("Sources/ForeignViewsNative/LinkedModules.swift", installSource(names));
  for (const { dir, definition } of sources) {
    const target = join("Sources", definition.module);
    files.set(join(target, "Bindings.swift"), generateSwift(definition));
    for (const file of definition.sources) files.set(join(target, file), await readFile(join(dir,file), "utf8"));
  }
  const hash = createHash("sha256").update(JSON.stringify([...files])).digest("hex").slice(0,24);
  const stage = resolve(root, ".build/modules", hash);
  for (const [file, text] of files) {
    const output = join(stage, file);
    if (await Bun.file(output).exists() && await readFile(output, "utf8") === text) continue;
    await mkdir(resolve(output, ".."), { recursive: true });
    const temporary = output + "." + crypto.randomUUID();
    await writeFile(temporary, text);
    await rename(temporary, output);
  }
  await $`swift build --package-path ${stage} -c ${configuration}`;
  return resolve(stage, ".build", configuration, "libForeignViewsNative.dylib");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const inputs = args.filter(arg => !arg.startsWith("-"));
  const apps = resolve(root, "apps");
  const list = inputs.length ? inputs : (await readdir(apps, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
  for (const name of list) {
    const app = resolve(name.includes("/") ? name : join(apps, name));
    const sources = await bindings(app, args.includes("--check"));
    if (!sources.length && inputs.length) throw Error("No " + appManifest + " in " + app);
    if (sources.length) console.log(name, "·", sources.map(s => s.definition.module).join(", "));
  }
}
