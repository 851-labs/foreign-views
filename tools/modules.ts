import { $ } from "bun";
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, resolve } from "node:path";
import {
  generateSwift, generateTypeScript, header, parseModule, type NativeModule, type LocalProduct,
} from "@foreign-views/core/generator";

const root = resolve(import.meta.dir, "..");
const appManifest = "foreign-views.json";
const generated = "foreign-views.generated.ts";
type Link = LocalProduct & { target: string };
type Source = { dir: string; definition: NativeModule; links: Link[] };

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
    const links: Link[] = [];
    for (const { path, product } of definition.packages ?? []) {
      const local = resolve(dir, path);
      if (!(await Bun.file(join(local, "Package.swift")).exists()))
        throw Error("Missing Package.swift for " + product + " in " + local);
      const full = await realpath(local);
      if (!(await lstat(join(full, "Package.swift"))).isFile())
        throw Error("Expected a regular Package.swift in " + full);
      links.push({ target: definition.module, product, path: full });
    }
    sources.push({ dir, definition, links });
  }
  return sources;
}

export async function bindings(app: string, check: boolean, swift = false) {
  const sources = await loadModules(app);
  if (!sources.length) return sources;
  const files = new Map([[join(app, generated), generateTypeScript(sources.map(s => s.definition))]]);
  if (swift) for (const {dir, definition} of sources) {
    // The module grammar requires one identifier followed by .swift,
    // so this generated name cannot be declared as a handwritten source.
    files.set(join(dir, "ForeignViews.generated.swift"), generateSwift(definition));
  }
  // Validate every destination before replacing either side of the contract.
  const pending = new Map<string,string>();
  for (const [output, text] of files) {
    const old = await Bun.file(output).exists() ? await readFile(output, "utf8") : undefined;
    if (text === old) continue;
    if (check) throw Error("Stale generated bindings at " + output + ". Run bun run modules " + (swift ? "--swift " : "") + app);
    if (old !== undefined && !old.startsWith(header)) throw Error("Refusing to overwrite handwritten file " + output);
    pending.set(output, text);
  }
  for (const [output, text] of pending) {
    const temporary = output + "." + crypto.randomUUID();
    try {
      await writeFile(temporary, text, {flag:"wx"});
      await rename(temporary, output);
    } finally { await rm(temporary, {force:true}); }
  }
  return sources;
}

// Keep the common schema and the development host complete. In a signed release,
// an unused re-export can still appear in Bun's graph with zero output bytes.
const optionalFeatures = {
  FV_OMIT_NAVIGATION: /\/(?:appkit|react|solid)\/src\/navigation\.ts$/,
  FV_OMIT_SUMMARY_LIST: /\/appkit\/src\/summary-list\.ts$/,
};
export type NativeOmission = keyof typeof optionalFeatures;

export function nativeOmissions(graph?: Bun.BuildMetafile): NativeOmission[] {
  if (!graph?.outputs) return [];
  const retained = new Set<string>();
  for (const output of Object.values(graph.outputs)) {
    if (!output.inputs) return [];
    for (const [path, contribution] of Object.entries(output.inputs)) {
      if (!Number.isFinite(contribution.bytesInOutput)) return [];
      if (contribution.bytesInOutput > 0) retained.add("/" + path.replaceAll("\\", "/"));
    }
  }
  // Unknown formats and prebundled SDKs get the full host.
  const sources = [...retained];
  if (!sources.some(path => /\/(?:packages|@foreign-views)\/core\/src\//.test(path))) return [];
  return (Object.keys(optionalFeatures) as NativeOmission[]).filter(flag =>
    !sources.some(path => optionalFeatures[flag].test(path)));
}

export function packageSource(names: string[], links: readonly Link[] = [], jsc = false,
    omissions: readonly NativeOmission[] = []) {
  if (names.some(name => /^ForeignViews(?:Native|Modules|Embedded|Window)$/i.test(name)))
    throw Error("Swift target name collides with the Foreign Views runtime");
  // Limit the flags to our target. App-owned modules and local products
  // should compile with exactly the same settings as in the full build.
  const settings = omissions.length ? ", swiftSettings: [" +
    omissions.map(flag => '.define("' + flag + '")').join(", ") + "]" : "";
  const dependencies = JSON.stringify(["ForeignViewsModules", ...names]);
  // Link by an explicit SwiftPM alias. A manifest's package display name,
  // product name, target name and checkout directory can all be different.
  const paths = [...new Set(links.map(link => link.path))].sort();
  const identities = new Set<string>();
  const packages = paths.map((path, index) => {
    const identity = basename(path).toLowerCase();
    if (identities.has(identity)) throw Error("Ambiguous Swift package directories named " + identity);
    identities.add(identity);
    if (/[\\\x00-\x1f\x7f]/.test(path)) throw Error("Unsupported character in package path");
    return '        .package(name: "FVLocal' + index + '", path: ' + JSON.stringify(path) + '),';
  });
  function target(name: string) {
    const products = links.filter(link => link.target === name).map(({ path, product }) =>
      '.product(name: ' + JSON.stringify(product) + ', package: "FVLocal' + paths.indexOf(path) + '")').sort();
    if (new Set(products).size !== products.length) throw Error("Duplicate local product for " + name);
    return '        .target(name: "' + name + '", dependencies: [' +
      ['"ForeignViewsModules"', ...products].join(", ") + ']),';
  }
  return [
    "// swift-tools-version: 6.2",
    "import PackageDescription",
    'let package = Package(name: "LinkedHost", platforms: [.macOS(.v26)],',
    jsc ? '    products: [.executable(name: "ForeignViewsWindow", targets: ["ForeignViewsWindow"])],'
      : '    products: [.library(name: "ForeignViewsNative", type: .dynamic, targets: ["ForeignViewsNative"])],',
    ...(packages.length ? ["    dependencies: [", ...packages, "    ],"] : []),
    "    targets: [",
    '        .target(name: "ForeignViewsModules"),',
    ...names.map(target),
    '        .target(name: "ForeignViewsNative", dependencies: ' + dependencies + settings + "),",
    ...(jsc ? [
      '        .target(name: "ForeignViewsEmbedded", dependencies: ["ForeignViewsNative", "ForeignViewsModules"]),',
      '        .executableTarget(name: "ForeignViewsWindow", dependencies: ["ForeignViewsEmbedded"],',
      '            linkerSettings: [.unsafeFlags(["-Xlinker", "-rpath", "-Xlinker", "@executable_path/../Frameworks"])]),',
    ] : []),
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
export async function buildModules(app: string, configuration: "debug" | "release",
    omissions: readonly NativeOmission[] = []) {
  const sources = await bindings(app, true);
  if (sources.length || omissions.length) return buildHost(sources, configuration, false, omissions);
}

/** The Swift executable links the same generated module registry as the
 * Bun library. Apps with the same module sources and features share a cached host. */
export async function buildWindowHost(app: string, main?: URL, accessibilityTesting = false,
    omissions: readonly NativeOmission[] = []) {
  if (accessibilityTesting && !main) throw Error("Test builds require a separate observer executable");
  return buildHost(await bindings(app, true), "release", true, omissions, main, accessibilityTesting);
}

async function buildHost(sources: Source[], configuration: "debug" | "release", jsc: boolean,
    omissions: readonly NativeOmission[], main?: URL, accessibilityTesting = false) {
  const names = sources.map(s => s.definition.module);
  const files = new Map<string, string>();
  files.set("Package.swift", packageSource(names, sources.flatMap(s => s.links), jsc, omissions));
  const targets = ["ForeignViewsNative", "ForeignViewsModules"];
  if (jsc) {
    targets.push("ForeignViewsEmbedded");
    files.set("Sources/ForeignViewsWindow/main.swift", main ? await readFile(main, "utf8") :
      "import ForeignViewsEmbedded\nStandalone.run()\n");
  }
  for (const target of targets) {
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
  const flags = accessibilityTesting ? ["-Xswiftc","-DFOREIGN_VIEWS_ACCESSIBILITY_TESTING"] : [];
  const hash = createHash("sha256").update(flags.join(" ")).update(JSON.stringify([...files])).digest("hex").slice(0,24);
  const stage = resolve(root, ".build/modules", hash);
  for (const [file, text] of files) {
    const output = join(stage, file);
    if (await Bun.file(output).exists() && await readFile(output, "utf8") === text) continue;
    await mkdir(resolve(output, ".."), { recursive: true });
    const temporary = output + "." + crypto.randomUUID();
    await writeFile(temporary, text);
    await rename(temporary, output);
  }
  await $`swift build --package-path ${stage} -c ${configuration} ${flags}`;
  return resolve(stage, ".build", configuration, jsc ? "ForeignViewsWindow" : "libForeignViewsNative.dylib");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg.startsWith("-") && arg !== "--swift" && arg !== "--check"))
    throw Error("Usage: bun run modules [--check] [--swift] <directory>");
  const inputs = args.filter(arg => !arg.startsWith("-"));
  const swift = args.includes("--swift");
  if (swift && !inputs.length) throw Error("Choose an app directory for --swift");
  const apps = resolve(root, "apps");
  const list = inputs.length ? inputs : (await readdir(apps, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
  for (const name of list) {
    const app = resolve(name.includes("/") ? name : join(apps, name));
    const sources = await bindings(app, args.includes("--check"), swift);
    if (!sources.length && inputs.length) throw Error("No " + appManifest + " in " + app);
    if (sources.length) console.log(name, "·", sources.map(s => s.definition.module).join(", "));
  }
}
