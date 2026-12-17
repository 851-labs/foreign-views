import { strict as assert } from "node:assert";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sdkRoot } from "../../cli/project";
import { targets, windowTargets } from "../../cli/targets";

export type BundleSize = { total: number; native: number; program: number };
type Baseline = {
  toolchain: { arch: string; bun: string; swift: string; macOSSDK: string };
  apps: Record<string, BundleSize>;
};

export const baselinePath = join(sdkRoot, "benchmarks/bundle-size/baseline.json");

// Keep this in step with bun run build --all and --all --jsc. The Swift panel
// host ships at the root alongside the Bun apps but runs JavaScriptCore.
export const bundles = new Map<string, string>();
for (const name of Object.values(targets)) {
  const runtime = name === targets.swatchbook ? "jsc" : "bun";
  bundles.set(runtime + "/" + name, join(sdkRoot, name + ".app"));
}
for (const name of [...windowTargets.map(id => targets[id]), "TinyWindow"])
  bundles.set("jsc/" + name, join(sdkRoot, ".build/jsc", name + ".app"));
bundles.set("bun/TinyWindow", join(sdkRoot, ".build/apps/TinyWindow.app"));

// Sum logical file lengths, like find -type f + stat. Never follow links,
// even if they point back to the bundle or to a directory outside it.
function* files(path: string, relative = ""): Generator<[string, number]> {
  const info = lstatSync(path);
  if (info.isFile()) yield [relative, info.size];
  if (info.isDirectory()) {
    for (const name of readdirSync(path))
      yield* files(join(path, name), join(relative, name));
  }
}

export function measureBytes(path: string): number {
  let total = 0;
  for (const [, bytes] of files(path)) total += bytes;
  return total;
}

export function measureBundle(key: string, app: string): BundleSize {
  assert(bundles.has(key), "Unknown size case " + key);
  const sizes = new Map(files(app));
  function required(path: string) {
    const size = sizes.get("Contents/" + path);
    assert(size, key + " needs a nonempty regular file at " + path);
    return size;
  }
  required("Info.plist");
  required("_CodeSignature/CodeResources");
  required("Resources/AppIcon.icns");
  required("Resources/LICENSE");
  const bun = key.startsWith("bun/");
  const exe = required("MacOS/" + key.split("/")[1]);
  let total = 0, native = 0, program = 0;
  for (const [file, bytes] of sizes) {
    total += bytes;
    if (file.startsWith("Contents/Frameworks/")) native += bytes;
    if (!bun && file.startsWith("Contents/Resources/") && file.endsWith(".js")) program += bytes;
  }
  if (bun) {
    required("Frameworks/libForeignViewsNative.dylib");
    program = exe;
  } else {
    native += exe;
    const panels = key === "jsc/Swatchbook" ? ["AppKit", "React", "Solid"] : ["Main"];
    for (const name of panels) required("Resources/" + name + ".js");
  }
  return { total, native, program };
}

export function readBaseline(path = baselinePath): Baseline {
  const baseline: Baseline = JSON.parse(readFileSync(path, "utf8"));
  for (const field of ["arch", "bun", "swift", "macOSSDK"] as const) {
    const value = baseline?.toolchain?.[field];
    assert(typeof value === "string" && value.trim(), "Invalid baseline toolchain " + field);
  }
  const apps = baseline.apps;
  for (const key of bundles.keys()) {
    const row = apps?.[key];
    assert(row, "Missing size baseline for " + key);
    for (const field of ["total", "native", "program"] as const)
      assert(Number.isSafeInteger(row[field]) && row[field] > 0, "Invalid " + field + " baseline for " + key);
    assert(row.total >= row.native + row.program, "Inconsistent total baseline for " + key);
  }
  for (const key of Object.keys(apps)) assert(bundles.has(key), "Stale size baseline for " + key);
  return baseline;
}

// A smaller icon cannot buy more native code, and a smaller host cannot
// hide growth in JavaScript. Compare unrounded byte counts independently.
export function regressions(key: string, actual: BundleSize, baseline: BundleSize): string[] {
  const limits = { total: 96 * 1024, native: 64 * 1024, program: (key.startsWith("bun/") ? 96 : 16) * 1024 };
  const errors = [];
  for (const field of ["total", "native", "program"] as const) {
    const limit = baseline[field] + limits[field];
    if (actual[field] > limit)
      errors.push(`${key} ${field} is ${actual[field]} bytes, ${actual[field] - limit} over the limit of ${limit} (baseline ${baseline[field]} + ${limits[field]})`);
  }
  return errors;
}

export function enforceSize(key: string, app: string): void {
  const errors = regressions(key, measureBundle(key, app), readBaseline().apps[key]);
  if (errors.length) throw Error(errors.join("\n"));
}
