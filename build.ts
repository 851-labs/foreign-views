import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { targets } from "./tools/targets";
import { buildModules } from "./tools/modules";

const args = process.argv.slice(2);
const custom = args.includes("--project");
const input = args[args.indexOf("--project") + 1];
if (custom && (!input || input.startsWith("-") || args.includes("--all")))
  throw Error("Use --project <app-directory> with a main.ts entry");
const project = custom ? resolve(input) : undefined;
process.chdir(import.meta.dir);
const dist = args.includes("--dist");
if (dist && !project) throw Error("--dist requires --project <app-directory>");
const names = args.filter(arg => !arg.startsWith("-"));
const selected = project ? [basename(project)] : args.includes("--all") ? Object.keys(targets) : names.length ? names : ["pulse"];
if (project) {
  if (names.length !== 1 || !/^[A-Za-z][A-Za-z0-9-]{0,79}$/.test(selected[0]))
    throw Error("Choose one project directory with a name containing letters, digits and hyphens");
  if (!await Bun.file(resolve(project, "main.ts")).exists()) throw Error("Expected a main.ts in " + project);
} else if (!selected.every(key => Object.hasOwn(targets, key))) {
  throw Error("Choose " + Object.keys(targets).join(", ") + ", --all or --project <app-directory>");
}
await $`bun tools/schema.ts --check`;
await $`swift build --package-path native -c release`;
await $`swift tools/Icons.swift ${project ? ["waveform"] : selected}`;

for (const key of selected) {
  const name = project ? key : targets[key as keyof typeof targets];
  const dir = project ?? "apps/" + key;
  const entry = dir + "/main.ts";
  const host = await buildModules(dir, "release") ?? "native/.build/release/libForeignViewsNative.dylib";
  const app = dist && project ? resolve(project, "dist", name + ".app")
    : (project ? ".build/apps/" : "") + name + ".app";
  const contents = app + "/Contents";
  const exe = contents + "/MacOS/" + name;
  const lib = contents + "/Frameworks/libForeignViewsNative.dylib";
  for (const part of ["MacOS","Frameworks","Resources"]) await mkdir(contents + "/" + part, { recursive: true });
  await Bun.write(contents + "/Resources/LICENSE", Bun.file("LICENSE"));
  const icon = project ? "waveform" : key;
  await $`iconutil -c icns .build/${icon}.iconset -o ${contents}/Resources/AppIcon.icns`;
  // Replace the executable and library by renaming. An open window may still
  // have the previous ones memory mapped.
  if (project ? args.includes("--solid") : key === "pulse-solid") {
    const { buildSolid } = await import("@foreign-views/solid/compiler");
    await buildSolid(entry, exe + ".new");
  } else {
    await $`bun build --compile --production ${entry} --outfile ${exe}.new`;
  }
  await $`mv ${exe}.new ${exe}`;
  const plist = (await Bun.file("Info.plist").text())
    .replaceAll("Foreign Views", name).replace("local.foreign-views.demo",
      (project ? "local.foreign-views.project." : "local.foreign-views.") + key);
  await Bun.write(contents + "/Info.plist", plist);
  await $`cp ${host} ${lib}.new`;
  await $`mv ${lib}.new ${lib}`;
  await $`codesign -fs - ${lib}`.quiet();
  await $`codesign -fs - --no-strict ${app}`.quiet();
  await $`codesign --verify --deep ${app}`;
  console.log("Built " + app);
  if (args.includes("--open")) await $`open -n ${app}`;
}
