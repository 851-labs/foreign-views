import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { baselinePath, bundles, measureBundle, readBaseline, regressions, type BundleSize } from "./bundle-size";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !["--tiny", "--update"].includes(args[0])))
  throw Error("Usage: bun tools/check/release/size.ts [--tiny | --update]");

const update = args[0] === "--update";
const previous = update ? undefined : readBaseline();
const apps: Record<string, BundleSize> = {};
const errors: string[] = [];
for (const key of [...bundles.keys()].sort()) {
  if (args[0] === "--tiny" && !key.endsWith("/TinyWindow")) continue;
  const app = bundles.get(key)!;
  try {
    const size = measureBundle(key, app);
    // Regular checks run immediately after the builder signs and verifies.
    // Never accept a replacement baseline from unsigned or modified files.
    if (previous) errors.push(...regressions(key, size, previous.apps[key]));
    else execFileSync("codesign", ["--verify", "--deep", app]);
    apps[key] = size;
  } catch (error) {
    errors.push(key + " — " + (error instanceof Error ? error.message : String(error)));
  }
}

console.log("Signed app bytes · native includes frameworks · program is the Bun executable or bundled JS");
console.table(apps);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else if (update) {
  // Only capture versions, never a hostname, user, timestamp or checkout path.
  const swift = execFileSync("swift", ["--version"], { encoding: "utf8", stdio: "pipe" }).match(/Swift version ([\d.]+)/)?.[1];
  if (!swift) throw Error("Cannot identify the Swift toolchain");
  const macOSSDK = execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-version"], { encoding: "utf8" }).trim();
  const toolchain = { arch: process.arch, bun: Bun.version, swift, macOSSDK };
  writeFileSync(baselinePath, JSON.stringify({ toolchain, apps }, null, 2) + "\n");
  console.log("Updated", Object.keys(apps).length, "size baselines. Review the byte changes before committing.");
} else {
  console.log(Object.keys(apps).length, "bundles within size limits.");
}
