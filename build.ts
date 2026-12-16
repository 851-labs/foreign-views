import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { targets, windowTargets } from "./tools/targets";
import { stageBundle, stageHost, stageSwiftProduct, stageWindow } from "./tools/bundle";
import { buildModules, buildWindowHost, nativeOmissions } from "./tools/modules";

const args = process.argv.slice(2);
const flags = ["--all", "--project", "--dist", "--jsc", "--solid", "--preview", "--all-native", "--open"];
const unknown = args.find(arg => arg.startsWith("-") && !flags.includes(arg));
if (unknown) throw Error("Unknown build option " + unknown + ". Expected one of " + flags.join(", "));
if (process.env.FOREIGN_VIEWS_OFFSCREEN === "1" && args.includes("--open")) {
  throw Error("--open launches a visible app. Omit it when building offscreen.");
}
const custom = args.includes("--project");
const jsc = args.includes("--jsc");
const input = args[args.indexOf("--project") + 1];
if (custom && (!input || input.startsWith("-") || args.includes("--all")))
  throw Error("Use --project <app-directory> with a main.ts entry");
const project = custom ? resolve(input) : undefined;
process.chdir(import.meta.dir);
const dist = args.includes("--dist");
const preview = args.includes("--preview");
if (preview && (project || args.length !== 2 || !args.includes("swatchbook")))
  throw Error("Use bun run snapshot swatchbook for a Swift host preview");
if (dist && !project) throw Error("--dist requires --project <app-directory>");
const names = args.filter(arg => !arg.startsWith("-"));
const all = jsc ? windowTargets : Object.keys(targets);
const selected = project ? [basename(project)] : args.includes("--all") ? all : names.length ? names : ["pulse"];
if (jsc && !project && selected.includes("swatchbook")) throw Error("Swatchbook already uses Swift and JavaScriptCore");
if (jsc && args.includes("--all"))
  console.log("Building JavaScriptCore windows. Skipping the Bun-only demos and Swatchbook.");
if (project) {
  if (names.length !== 1 || !/^[A-Za-z][A-Za-z0-9-]{0,79}$/.test(selected[0]))
    throw Error("Choose one project directory with a name containing letters, digits and hyphens");
  if (!await Bun.file(resolve(project, "main.ts")).exists()) throw Error("Expected a main.ts in " + project);
} else if (!selected.every(key => Object.hasOwn(targets, key))) {
  throw Error("Choose " + Object.keys(targets).join(", ") + ", --all or --project <app-directory>");
}
await $`bun tools/schema.ts --check`;
let stockHostBuilt = false;
await $`swift tools/Icons.swift ${project ? ["waveform"] : selected}`;

for (const key of selected) {
  const name = project ? key : targets[key as keyof typeof targets];
  const dir = project ?? "apps/" + key;
  const entry = dir + "/main.ts";
  const embedded = !project && key === "swatchbook";
  const solid = project ? args.includes("--solid") : key === "pulse-solid";
  const id = (project ? "local.foreign-views.project." : "local.foreign-views.") + key + (jsc ? ".jsc" : "");
  const app = dist && project ? resolve(project, "dist", jsc ? "jsc" : "", name + ".app")
    : (jsc ? ".build/jsc/" : project ? ".build/apps/" : preview ? ".build/preview/" : "") + name + ".app";
  await stageBundle(app, id, async staged => {
    const contents = staged + "/Contents";
    const exe = contents + "/MacOS/" + name;
    for (const part of ["MacOS","Frameworks","Resources"]) await mkdir(contents + "/" + part, { recursive: true });
    await Bun.write(contents + "/Resources/LICENSE", Bun.file("LICENSE"));
    const icon = project ? "waveform" : key;
    await $`iconutil -c icns .build/${icon}.iconset -o ${contents}/Resources/AppIcon.icns`;
    const features = (graph?: Bun.BuildMetafile) => {
      const omitted = nativeOmissions(args.includes("--all-native") ? undefined : graph);
      if (omitted.length) console.log("Omitting unused native features", omitted.map(f => f.slice(8)).join(", "));
      return omitted;
    };
    if (jsc) {
      const { compileWindow } = await import("./tools/embed");
      const { script, metafile } = await compileWindow(entry, solid);
      const host = await buildWindowHost(dir, undefined, false, features(metafile));
      await stageWindow(host, exe, contents, script);
    } else if (embedded) {
      const { buildPanelHost } = await import("./tools/panel-host");
      const { product, scripts } = await buildPanelHost(dir, ["AppKit.ts", "React.tsx", "Solid.tsx"],
        preview, args.includes("--all-native"));
      if (preview) await $`ditto --norsrc --noextattr ${product} ${exe}`;
      else await stageSwiftProduct(product, exe);
      for (const [file, script] of scripts) await Bun.write(contents + "/Resources/" + file, script);
    } else {
      let graph: Bun.BuildMetafile | undefined;
      if (solid) {
        const { buildSolid } = await import("@foreign-views/solid/compiler");
        graph = await buildSolid(entry, exe);
      } else {
        // Keep the graph outside the signed .app, inside stageBundle's scratch folder.
        const meta = resolve(staged, "..", "bundle-meta.json");
        await $`bun build --compile --production ${entry} --outfile ${exe} --metafile=${meta}`;
        graph = await Bun.file(meta).json();
      }
      const host = await buildModules(dir, "release", features(graph));
      if (!host && !stockHostBuilt) {
        await $`swift build --package-path native -c release`;
        stockHostBuilt = true;
      }
      await stageHost(host ?? "native/.build/release/libForeignViewsNative.dylib", contents, !!host);
    }
    const plist = (await Bun.file("Info.plist").text())
      .replaceAll("Foreign Views", name).replace("local.foreign-views.demo", id);
    await Bun.write(contents + "/Info.plist", plist);
    await $`codesign -fs - --no-strict ${staged}`.quiet();
    await $`codesign --verify --deep ${staged}`;
  });
  console.log("Built " + app);
  if (args.includes("--open")) await $`open -n ${app}`;
}
