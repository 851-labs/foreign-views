import { $ } from "bun";
import { mkdir } from "node:fs/promises";

process.chdir(import.meta.dir);
const targets = {
  pulse: "Pulse React",
  "pulse-solid": "Pulse Solid",
  lumen: "Lumen",
  relay: "Relay",
  inspector: "Glasswave Inspector",
  mail: "Mail Demo",
  siri: "Siri Demo",
};
const args = process.argv.slice(2);
const names = args.filter(arg => !arg.startsWith("-"));
const selected = args.includes("--all") ? Object.keys(targets) : names.length ? names : ["pulse"];
if (!selected.every(key => Object.hasOwn(targets, key))) throw Error("Choose " + Object.keys(targets).join(", ") + " or --all");
await $`bun tools/schema.ts --check`;
await $`swift build --package-path native -c release`;
await $`swift tools/Icons.swift ${selected}`;

for (const key of selected) {
  const name = targets[key as keyof typeof targets];
  const entry = "apps/" + key + "/main.ts";
  const app = name + ".app";
  const contents = app + "/Contents";
  const exe = contents + "/MacOS/" + name;
  const lib = contents + "/Frameworks/libGlassNative.dylib";
  for (const part of ["MacOS","Frameworks","Resources"]) await mkdir(contents + "/" + part, { recursive: true });
  await $`iconutil -c icns .build/${key}.iconset -o ${contents}/Resources/AppIcon.icns`;
  // Replace the executable and library by renaming. An open window may still
  // have the previous ones memory mapped.
  if (key === "pulse-solid") {
    const { buildSolid } = await import("@glasswave/solid/compiler");
    await buildSolid(entry, exe + ".new");
  } else {
    await $`bun build --compile --production ${entry} --outfile ${exe}.new`;
  }
  await $`mv ${exe}.new ${exe}`;
  const plist = (await Bun.file("Info.plist").text())
    .replaceAll("Glasswave", name).replace("local.glasswave.demo", "local.glasswave." + key);
  await Bun.write(contents + "/Info.plist", plist);
  await $`cp native/.build/release/libGlassNative.dylib ${lib}.new`;
  await $`mv ${lib}.new ${lib}`;
  await $`codesign -fs - ${lib}`.quiet();
  await $`codesign -fs - --no-strict ${app}`.quiet();
  await $`codesign --verify --deep ${app}`;
  console.log("Built " + app);
  if (args.includes("--open")) await $`open -n ${app}`;
}
