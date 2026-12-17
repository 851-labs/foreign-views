import { afterEach, beforeEach, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { baselinePath, bundles, enforceSize, measureBundle, measureBytes, readBaseline, regressions } from "../check/release/bundle-size";
import { targets, windowTargets } from "../cli/targets";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "bundle sizes ")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function file(path: string, size: number) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "");
  truncateSync(path, size);
  return path;
}

function fixture(app: string, name: string) {
  const contents = join(app, "Contents");
  for (const path of ["Info.plist", "_CodeSignature/CodeResources", "Resources/AppIcon.icns", "Resources/LICENSE"])
    file(join(contents, path), 1);
  file(join(contents, "MacOS", name), 10);
  return contents;
}

test("the committed baseline covers every default and JSC build plus both labels", () => {
  const { apps } = readBaseline();
  const keys = Object.values(targets).map(name => (name === targets.swatchbook ? "jsc/" : "bun/") + name);
  keys.push(...windowTargets.map(id => "jsc/" + targets[id]), "bun/TinyWindow", "jsc/TinyWindow");
  expect(Object.keys(apps).sort()).toEqual(keys.sort());
  expect(bundles.get("jsc/Swatchbook")).toBe(join(import.meta.dir, "../../Swatchbook.app"));
});

test("logical bytes include nested and sparse files and skip every symlink", () => {
  const path = file(join(dir, "a", "file"), 100_001);
  file(join(dir, "b"), 3);
  symlinkSync(dir, join(dir, "a", "cycle"));
  symlinkSync(path, join(dir, "duplicate"));
  symlinkSync(join(dir, "nothing"), join(dir, "dangling"));
  expect(measureBytes(dir)).toBe(100_004);
  expect(measureBytes(path)).toBe(100_001);
  expect(measureBytes(join(dir, "duplicate"))).toBe(0);
  expect(() => measureBytes(join(dir, "absent"))).toThrow();
});

test("Bun charges native libraries separately from its executable and rejects linked replacements", () => {
  const contents = fixture(dir, "Mail Demo");
  const lib = file(join(contents, "Frameworks/libForeignViewsNative.dylib"), 30);
  file(join(contents, "Frameworks/other.dylib"), 5);
  expect(measureBundle("bun/Mail Demo", dir)).toEqual({ total: 49, native: 35, program: 10 });
  rmSync(lib);
  symlinkSync("other.dylib", lib);
  expect(() => measureBundle("bun/Mail Demo", dir)).toThrow(/libForeignViewsNative/);
  expect(() => enforceSize("bun/unknown", dir)).toThrow(/Unknown size case/);
});

test("the embedded app counts all three panels and requires each one", () => {
  const contents = fixture(dir, "Swatchbook");
  const key = "jsc/Swatchbook";
  for (const name of ["AppKit", "React", "Solid"]) file(join(contents, "Resources", name + ".js"), 7);
  expect(measureBundle(key, dir)).toEqual({ total: 35, native: 10, program: 21 });
  truncateSync(join(contents, "Resources/React.js"), 0);
  expect(() => measureBundle(key, dir)).toThrow(/React.js/);
});

test("exact byte limits pass, one byte over fails even if another component shrinks", () => {
  const base = { total: 1_000_000, native: 200_000, program: 200_000 };
  for (const [key, js] of [["bun/TinyWindow", 96], ["jsc/TinyWindow", 16]] as const) {
    for (const [field, kib] of [["total", 96], ["native", 64], ["program", js]] as const) {
      const value = base[field] + kib * 1024;
      const actual = { ...base, total: base.total - 1, [field]: value };
      expect(regressions(key, actual, base)).toEqual([]);
      actual[field]++;
      expect(regressions(key, actual, base)).toEqual([expect.stringContaining(key + " " + field)]);
      expect(regressions(key, actual, base)[0]).toContain("1 over the limit");
    }
  }
  const contents = fixture(dir, "TinyWindow");
  const key = "jsc/TinyWindow";
  const script = file(join(contents, "Resources/Main.js"), readBaseline().apps[key].program + 16 * 1024);
  expect(() => enforceSize(key, dir)).not.toThrow();
  file(script, measureBytes(script) + 1);
  expect(() => enforceSize(key, dir)).toThrow(/jsc\/TinyWindow program.*1 over/);
});

test("bad metadata, missing or stale cases and malformed sizes cannot disable a limit", () => {
  const path = join(dir, "baseline.json");
  const baseline = readBaseline(), key = "jsc/TinyWindow";
  const row = baseline.apps[key];
  function check(value: unknown) {
    writeFileSync(path, JSON.stringify(value));
    expect(() => readBaseline(path)).toThrow();
  }
  check(null);
  check({ apps: baseline.apps });
  check({ ...baseline, apps: { ...baseline.apps, [key]: undefined } });
  check({ ...baseline, apps: { ...baseline.apps, stale: row } });
  for (const native of [null, undefined, "42", -1, 0, 1.5, 2 ** 53, row.total])
    check({ ...baseline, apps: { ...baseline.apps, [key]: { ...row, native } } });
});

test("the CLI accepts a label-only comparison but never a partial update", () => {
  const cli = "tools/check/release/size.ts";
  for (const name of [cli, "tools/check/release/bundle-size.ts", "tools/cli/targets.ts", "tools/cli/project.ts"]) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(import.meta.dir, "../..", name), target);
  }
  const path = join(dir, "benchmarks/bundle-size/baseline.json");
  mkdirSync(dirname(path), { recursive: true });
  copyFileSync(baselinePath, path);
  // The SDK owns the baseline and bundles even when the caller is in a subdirectory.
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, join(dir, cli), ...args], { cwd: dirname(path) });
  expect(run("--update").exitCode).toBe(1);
  const bun = fixture(join(dir, ".build/apps/TinyWindow.app"), "TinyWindow");
  file(join(bun, "Frameworks/libForeignViewsNative.dylib"), 24);
  expect(run("--tiny").exitCode).toBe(1);
  const jsc = fixture(join(dir, ".build/jsc/TinyWindow.app"), "TinyWindow");
  file(join(jsc, "Resources/Main.js"), 9);
  expect(run("--tiny").exitCode).toBe(0);
  expect(run().exitCode).toBe(1);
  expect(run("--tiny", "--update").exitCode).toBe(1);
  const invalid = run("--other");
  expect(invalid.exitCode).toBe(1);
  expect(invalid.stderr.toString()).toContain("Usage: bun " + cli);
  expect(readFileSync(path, "utf8")).toEqual(readFileSync(baselinePath, "utf8"));
});
