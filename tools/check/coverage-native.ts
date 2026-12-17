import { lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { nativePackage, nativeSources } from "../../packages/core/src/native-paths";

const checkout = resolve(import.meta.dir, "../..");
type FileCoverage = { path: string; target: string; covered: number; total: number; missed: number[] };
type Lines = Map<number, boolean>;
type LlvmReport = {
  files: { filename: string; summary: { lines: { count: number; covered: number } } }[];
  functions: { name: string; filenames: string[]; regions: number[][] }[];
};

// llvm-cov's file view merges overlapping lines. A closure can have zero hits
// even when its enclosing expression on that same line executed. Use the
// function view for locations, and reconcile every count against LLVM's totals.
export function nativeFileCoverage(root: string, report: string, listing: string): FileCoverage[] {
  const { data } = JSON.parse(report) as { data: LlvmReport[] };
  if (data.length !== 1) throw Error("Expected one LLVM coverage report");
  const files = new Map<string, Map<string, Lines>>();
  const sources = join(root, nativeSources);
  if (!lstatSync(sources).isDirectory()) throw Error("Expected a Swift source directory at " + sources);
  for (const entry of new Bun.Glob("**/*").scanSync({ cwd: sources, dot: true, onlyFiles: false })) {
    const path = join(nativeSources, entry);
    const stat = lstatSync(join(root, path));
    if (stat.isSymbolicLink()) throw Error("Cannot verify linked Swift source: " + path);
    if (stat.isFile() && path.endsWith(".swift")) files.set(path, new Map());
  }
  if (!files.size) throw Error("No Swift sources found in " + nativeSources);

  const functions = new Map<string, Lines>();
  for (const fn of data[0].functions) {
    const definitions = files.get(relative(root, fn.filenames[0]));
    // Even with a path filter, export includes functions from the test bundles.
    if (!definitions) continue;
    const [line, column] = fn.regions[0];
    const key = line + ":" + column;
    // LLVM groups specializations of the same definition by source location.
    if (!definitions.has(key)) definitions.set(key, new Map());
    if (functions.has(fn.name)) throw Error("Duplicate Swift function: " + fn.name);
    functions.set(fn.name, definitions.get(key)!);
  }

  let lines: Lines | undefined;
  for (const row of listing.split(/\r?\n/)) {
    if (!row) continue;
    const match = row.match(/^\s*([1-9]\d*)\|\s*([01]?)\|/);
    if (match && lines) {
      const line = Number(match[1]);
      if (match[2]) lines.set(line, match[2] === "1" || lines.get(line) === true);
    } else {
      const name = row.slice(0, -1);
      lines = functions.get(name);
      if (!row.endsWith(":") || !lines) throw Error("Invalid LLVM function view: " + row);
      functions.delete(name);
    }
  }
  if (functions.size) throw Error("Incomplete LLVM function view: " + functions.keys().next().value);

  const result: FileCoverage[] = [];
  for (const file of data[0].files) {
    const path = relative(root, file.filename);
    const definitions = files.get(path);
    if (!definitions) throw Error("Unknown or duplicate Swift source: " + path);
    files.delete(path);
    const { count: total, covered } = file.summary.lines;
    let measured = 0;
    const misses: number[] = [];
    for (const lines of definitions.values()) {
      measured += lines.size;
      for (const [line, hit] of lines) if (!hit) misses.push(line);
    }
    if (!measured || measured !== total || measured - misses.length !== covered)
      throw Error("Incomplete LLVM line counts for " + path + ": " + (measured - misses.length) + "/" + measured +
        " in function view, " + covered + "/" + total + " in summary");
    const target = relative(nativeSources, path).split("/")[0];
    result.push({ path, target, covered, total, missed: [...new Set(misses)].sort((a, b) => a - b) });
  }
  if (files.size) throw Error("Missing Swift coverage: " + [...files.keys()].join(", "));
  return result.sort((a, b) => a.path.localeCompare(b.path));
}

export function requireSwiftTests(output: string, bundles: number) {
  const runs = [...output.matchAll(/Test run with ([1-9]\d*) tests? (?:in \d+ suites? )?passed/g)];
  if (!runs.length || runs.length !== bundles || runs.length !== output.match(/Test run with /g)?.length ||
      /LLVM Profile (?:Error|Warning)|Run bun tools\/check\/scenes\.ts before swift test|(?:Test|Suite) .+ skipped/.test(output))
    throw Error("Missing or incomplete Swift test results\n" + output);
  return runs.reduce((count, match) => count + Number(match[1]), 0);
}

export function nativeProfiles(defaultProfile: string, extras: string) {
  // llvm-profdata silently ignores an empty input even with --failure-mode=any.
  const profiles = [defaultProfile, ...readdirSync(extras).sort().map(name => join(extras, name))];
  for (const path of profiles) {
    const stat = lstatSync(path);
    if (!stat.isFile() || !stat.size) throw Error("Invalid or empty LLVM profile: " + path);
  }
  return profiles;
}

export async function nativeCoverage(): Promise<FileCoverage[]> {
  const scratch = mkdtempSync(join(tmpdir(), "foreign-views-native-coverage-"));
  const extras = join(scratch, "extras");
  const build = join(scratch, "build");
  const debug = join(build, "debug");
  const env: NodeJS.ProcessEnv = { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0",
    FOREIGN_VIEWS_SNAPSHOT: "", FV_NATIVE_COVERAGE_DIR: extras, FV_NATIVE_FRAMES_DIR: join(scratch, "frames") };
  delete env.LLVM_PROFILE_FILE;
  function run(...argv: string[]) {
    const { success, stdout, stderr } = Bun.spawnSync(argv, { cwd: checkout, env, stdout: "pipe", stderr: "pipe" });
    const errors = stderr.toString();
    if (!success || (argv[0] === "xcrun" && errors.trim()))
      throw Error(argv.slice(0, 3).join(" ") + " failed\n" + errors + stdout.toString());
    return stdout.toString() + errors;
  }

  try {
    mkdirSync(extras);
    run(process.execPath, "tools/check/scenes.ts");
    const start = performance.now();
    const tests = run("swift", "test", "--package-path", nativePackage, "--scratch-path", build,
      "--jobs", "2", "--no-parallel", "--enable-code-coverage");
    const elapsed = ((performance.now() - start) / 1000).toFixed(3);
    const bundles = readdirSync(debug).filter(name => name.endsWith(".xctest")).sort()
      .map(name => join(debug, name, "Contents", "MacOS", name.slice(0, -".xctest".length)));
    if (!bundles.length) throw Error("No Swift test bundles found");
    const count = requireSwiftTests(tests, bundles.length);
    console.log("SwiftPM built and ran " + count + " tests in " + elapsed + "s");

    // SwiftPM merges the runners' profiles. Tests that launch a separate host
    // can direct its LLVM_PROFILE_FILE into this run's private directory.
    const profiles = nativeProfiles(join(debug, "codecov/default.profdata"), extras);
    const merged = join(scratch, "tests.profdata");
    run("xcrun", "llvm-profdata", "merge", "--failure-mode=any", "--num-threads=2", "-o", merged, ...profiles);
    const args = ["--num-threads=2", "--instr-profile=" + merged, bundles[0],
      ...bundles.slice(1).map(name => "--object=" + name), join(checkout, nativeSources)];
    const report = run("xcrun", "llvm-cov", "export", ...args);
    const listing = run("xcrun", "llvm-cov", "show", "--name-regex=.*", "--binary-counters",
      "--show-line-counts", "--use-color=false", ...args);
    return nativeFileCoverage(checkout, report, listing);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { ranges } = await import("./coverage");
  const files = await nativeCoverage();
  for (const target of new Set(files.map(file => file.target))) {
    const group = files.filter(file => file.target === target);
    const total = group.reduce((sum, file) => sum + file.total, 0);
    const covered = group.reduce((sum, file) => sum + file.covered, 0);
    console.log(target + " " + covered + "/" + total + " lines, " + (total - covered) + " missed");
  }
  for (const file of files) if (file.covered !== file.total) {
    console.error(file.path + ":" + ranges(file.missed) + " (" + (file.total - file.covered) + " missed)");
    process.exitCode = 1;
  }
}
