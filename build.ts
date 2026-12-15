import { $ } from "bun";
import { mkdir } from "node:fs/promises";

process.chdir(import.meta.dir);
const app = "Glasswave.app";
const contents = app + "/Contents";
await mkdir(contents + "/MacOS", { recursive: true });
await mkdir(contents + "/Frameworks", { recursive: true });
await $`swift build --package-path native -c release`;
await $`bun build --compile main.ts --outfile ${contents}/MacOS/Glasswave`;
await Bun.write(contents + "/Info.plist", Bun.file("Info.plist"));
const lib = contents + "/Frameworks/libGlassNative.dylib";
await $`cp native/.build/release/libGlassNative.dylib ${lib}.new`;
await $`mv ${lib}.new ${lib}`;
await $`codesign -fs - ${lib}`.quiet();
await $`codesign -fs - --no-strict ${app}`.quiet();
await $`codesign --verify --deep ${app}`;
console.log("Built " + app);
if (process.argv.includes("--open")) await $`open -n ${app}`;
