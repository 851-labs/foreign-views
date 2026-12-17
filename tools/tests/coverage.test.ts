import { afterEach, beforeEach, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { nativeSources } from "../../packages/core/src/native-paths";
import { coverageReport, packageCoverage } from "../check/coverage";

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "coverage fixture ")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, source: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), source);
}

const names = ["appkit", "core", "metal", "react", "solid", "swiftui"];
const source = "packages/core/src/lib.ts";
const report = (rows: string) => "TN:\nSF:" + source + "\n" + rows + "\nend_of_record\n";

test("LCOV validates each run before taking the union of hits across processes", () => {
  write(source, "export const a = 1;\nexport const b = 2;\nexport const c = 3;\n");
  const first = report("DA:1,4\nDA:2,0\nDA:3,0\nLF:3\nLH:1");
  const second = report("DA:1,0\nDA:2,2\nDA:3,0\nLF:3\nLH:1");
  const files = packageCoverage(root, [first, second]);
  expect(files).toEqual([{ path: source, total: 3, covered: 2, missed: [3], unloaded: false }]);
  expect(packageCoverage(root, [second, first])).toEqual(files);
  expect(() => packageCoverage(root, [first, second.replace("DA:3", "DA:4")])).toThrow(/Inconsistent/);
  expect(() => packageCoverage(root, [first, report("LF:0\nLH:0")])).toThrow(/Inconsistent/);
  for (const bad of ["", first.slice(0, -3), first + first, first.replace("LF:3", "LF:1"),
    first.replace("LH:1", "LH:2"), first.replace("DA:2", "DA:1"), first.replace("DA:2", "DA:0"),
    first.replace("2,0", "2,-1"), first.replace(source, "packages/core/src/moved.ts")])
    expect(() => packageCoverage(root, [bad])).toThrow(/LCOV/);
});

test("compiler-erased declarations need no hits, while runtime values and side effects require a line map", () => {
  write("packages/core/src/ambient.d.ts", "declare const name: string;");
  write("packages/core/src/nested/types.ts", "export namespace JSX { export interface Element {} }");
  write("packages/core/src/view.tsx", "import type { Foo } from './types'; export type View = Foo;");
  write("packages/core/src/types.cts", "export type View = number;");
  write("packages/core/src/legacy.ts", "export = () => 1;");
  write("packages/core/src/require.ts", "import D = require('d');");
  write(source, "export enum State { Ready }");
  write("packages/core/src/register.ts", "import './lib';");
  const files = packageCoverage(root, [report("LF:0\nLH:0")]);
  expect(files.length).toBe(7);
  expect(files.filter(f => f.unloaded).map(f => f.path)).toEqual([
    "packages/core/src/legacy.ts", source, "packages/core/src/register.ts", "packages/core/src/require.ts",
  ]);
});

test("changing a JS or TS extension cannot hide an untested module", () => {
  const paths = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"].map(ext => "packages/core/src/run." + ext);
  for (const path of paths) write(path, "export const answer = 42;");
  for (const ext of ["ts", "cts", "mts"]) write("packages/core/src/ambient.d." + ext, "declare const value: string;");
  const files = packageCoverage(root, []);
  expect(files.filter(file => file.unloaded).map(file => file.path)).toEqual(paths.sort());
});

test("a linked source file or directory cannot silently disappear from the inventory", () => {
  write(source, "export const name = 'example';");
  for (const [target, name] of [["lib.ts", "link.ts"], [".", "linked-dir"]]) {
    const link = join(root, "packages/core/src", name);
    symlinkSync(target, link);
    expect(() => packageCoverage(root, [])).toThrow(/source symlink/);
    rmSync(link);
  }
});

test("all seven packages are required and a single missed line fails regardless of rounding", () => {
  const files = names.map(name => ({ path: "packages/" + name + "/src/index.ts", covered: 1, total: 1, missed: [] as number[] }));
  expect(coverageReport(files, true).errors).toEqual([]);
  expect(coverageReport(files, false).errors).toEqual(["native — no executable lines measured"]);
  expect(coverageReport(files, false).summary.at(-1)).toContain("incomplete");
  expect(() => coverageReport([...files, files[0]], true)).toThrow(/Duplicate/);
  expect(() => coverageReport([{ ...files[0], missed: [1] }], true)).toThrow(/Invalid/);
  const native = nativeSources + "/App/View.swift";
  files.push({ path: native, covered: 99_999, total: 100_000, missed: [23] });
  const result = coverageReport(files, false);
  expect(result.errors).toEqual([native + ":23 (1 missed)"]);
  expect(result.summary.at(-1)).toContain("100005/100006 lines, 1 missed");
  expect(result.summary.at(-1)).not.toContain("100%");
  for (const name of names) expect(coverageReport(files.filter(f => !f.path.includes("/" + name + "/")), false).errors)
    .toContain(name + " — no executable lines measured");
});

test("the local gate catches new untracked code and skipped suites in an isolated workspace", () => {
  write("package.json", JSON.stringify({ scripts: { test: "bun test ./packages" } }));
  mkdirSync(join(root, "tools/check"), { recursive: true });
  copyFileSync(resolve(import.meta.dir, "../check/coverage.ts"), join(root, "tools/check/coverage.ts"));
  symlinkSync(resolve(import.meta.dir, "../../node_modules"), join(root, "node_modules"), "dir");
  for (const name of names) write("packages/" + name + "/src/index.ts", 'export const name = "' + name + '";\n');
  write(source, "export function isolated() {\n  return 42;\n}\n");
  write("packages/core/tests/child.isolated.ts", [
    'import { expect, test } from "bun:test";',
    'import { isolated } from "../src/lib";',
    'test("isolated", () => expect([process.env.NODE_ENV, isolated()]).toEqual(["production", 42]));',
  ].join("\n"));
  const suite = "packages/core/tests/all.test.ts";
  const main = [
    'import { expect, test } from "bun:test";',
    'test("test mode", () => expect(process.env.NODE_ENV).toBe("test"));',
    'import { runIsolatedTest } from "../../../tools/check/coverage";',
    ...names.map(name => 'import { name as ' + name + ' } from "../../' + name + '/src/index";'),
    'test("names", () => expect([' + names.join(",") + ']).toEqual(' + JSON.stringify(names) + '));',
    'test("child", () => runIsolatedTest(import.meta.dir + "/child.isolated.ts", { NODE_ENV: "production" }));',
  ].join("\n");
  write(suite, main);

  function run(success: boolean) {
    const result = Bun.spawnSync([process.execPath, "tools/check/coverage.ts", "--ts"], {
      cwd: root, env: { ...process.env, TMPDIR: root, NODE_ENV: "production" }, stdout: "pipe", stderr: "pipe",
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.success !== success) throw Error(output);
    expect(readdirSync(root).some(name => name.startsWith("foreign-views-coverage-"))).toBe(false);
    return output;
  }

  expect(run(true)).toContain("0 missed, 100%");
  write(suite, main + '\ntest.skip("skip", () => {});');
  expect(run(false)).toContain("Skipped tests: 1");
  write(suite, main);
  const extra = "packages/core/src/new/untested.tsx";
  write(extra, 'throw new Error("Do not execute untested modules");');
  expect(run(false)).toContain(extra + " — no executable line map");
  rmSync(join(root, extra));
  write(source, "export function isolated() {\n  return 42;\n}\nexport function missed() {\n  return 0;\n}\n");
  expect(run(false)).toMatch(/packages\/core\/src\/lib\.ts:(?:4-)?5 \([12] missed\)/);
  write(suite, 'import { test } from "bun:test"; test.skip("skip", () => {});');
  expect(run(false)).toContain("no tests ran");
}, 20_000);
