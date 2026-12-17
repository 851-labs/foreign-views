import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nativeSources } from "../../packages/core/src/native-paths";
import { nativeFileCoverage, nativeProfiles, requireSwiftTests } from "../check/coverage-native";

let root: string;
const target = "Example";
const path = join(nativeSources, target, "Use.swift");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "swift coverage fixture "));
  mkdirSync(join(root, nativeSources, target), { recursive: true });
  writeFileSync(join(root, path), "func use() {\n  consume({ 1 }, { 2 })\n}\n");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function report(covered = 3, count = 5) {
  const filename = join(root, path);
  const fn = (name: string, line: number, column: number) =>
    ({ name, filenames: [filename], regions: [[line, column]] });
  return JSON.stringify({ data: [{
    files: [{ filename, summary: { lines: { count, covered } } }],
    functions: [fn("use", 1, 12), fn("use.specialized", 1, 12), fn("closure1", 2, 11), fn("closure2", 2, 18)],
  }] });
}

const listing = [
  "use:", "  1| 1|func use() {", "  2| 1|  consume({ 1 }, { 2 })", "  3| 1|}", "",
  "use.specialized:", "  1| 0|func use() {", "  2| 0|  consume({ 1 }, { 2 })", "  3| 0|}", "",
  "closure1:", "  2| 0|  consume({ 1 }, { 2 })", "",
  "closure2:", "  2| 0|  consume({ 1 }, { 2 })", "",
].join("\n");

test("LLVM counts separate closures on a hit line and unions specializations by definition", () => {
  expect(nativeFileCoverage(root, report(), listing)).toEqual([{ path, target, total: 5, covered: 3, missed: [2] }]);
  expect(nativeFileCoverage(root, report(5), listing.replaceAll("| 0|", "| 1|")))
    .toEqual([{ path, target, total: 5, covered: 5, missed: [] }]);
});

test("LLVM counts, listing and disk inventory must agree", () => {
  expect(() => nativeFileCoverage(root, report(5), listing)).toThrow("Incomplete LLVM line counts");
  expect(() => nativeFileCoverage(root, report(), listing.split("closure2:")[0])).toThrow("Incomplete LLVM function view");
  expect(() => nativeFileCoverage(root, report(), listing.replace("| 0|", "| ?|"))).toThrow("Invalid LLVM");
  writeFileSync(join(root, nativeSources, target, "New.swift"), "func fresh() {}\n");
  expect(() => nativeFileCoverage(root, report(), listing)).toThrow("New.swift");
});

test("the native inventory cannot silently skip a symlinked source", () => {
  symlinkSync("Use.swift", join(root, nativeSources, target, "Alias.swift"));
  expect(() => nativeFileCoverage(root, report(), listing)).toThrow("Alias.swift");
  rmSync(join(root, nativeSources, target, "Alias.swift"));
  symlinkSync("..", join(root, nativeSources, target, "Cycle"), "dir");
  expect(() => nativeFileCoverage(root, report(), listing)).toThrow("Cycle");
});

test("successful process exit alone cannot certify a Swift test run", () => {
  const passed = "Test run with 1 test in 0 suites passed after 0.5 seconds.";
  expect(requireSwiftTests(passed, 1)).toBe(1);
  expect(requireSwiftTests(passed + "\nTest run with 12 tests in 2 suites passed", 2)).toBe(13);
  expect(() => requireSwiftTests(passed, 2)).toThrow();
  expect(() => requireSwiftTests(passed + "\n" + passed, 1)).toThrow();
  expect(() => requireSwiftTests("Test run with 0 tests in 0 suites passed", 1)).toThrow();
  expect(() => requireSwiftTests(passed + "\nTest run with 0 tests passed", 1)).toThrow();
  expect(() => requireSwiftTests(passed + "\nTest run with 3 tests failed", 1)).toThrow();
  expect(() => requireSwiftTests("Build complete!", 1)).toThrow();
  expect(() => requireSwiftTests("Run bun tools/check/scenes.ts before swift test to include demo frames.\n" + passed, 1)).toThrow();
  expect(() => requireSwiftTests("LLVM Profile Error: write failed\n" + passed, 1)).toThrow();
  expect(() => requireSwiftTests("Test example() skipped\n" + passed, 1)).toThrow();
  expect(() => requireSwiftTests("Suite examples skipped\n" + passed, 1)).toThrow();
});

test("an empty child profile cannot be masked by a valid SwiftPM profile", () => {
  const parent = join(root, "default.profdata");
  const extras = join(root, "extras");
  const child = join(extras, "app-123.profraw");
  mkdirSync(extras);
  writeFileSync(parent, "parent");
  writeFileSync(child, "");
  expect(() => nativeProfiles(parent, extras)).toThrow("app-123.profraw");
  writeFileSync(child, "child");
  expect(nativeProfiles(parent, extras)).toEqual([parent, child]);
});
