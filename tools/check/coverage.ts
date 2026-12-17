import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import ts from "typescript";

type FileCoverage = { path: string; covered: number; total: number; missed: number[]; unloaded?: boolean };
type LineMap = Map<number, boolean>;
const packages = ["appkit", "core", "metal", "react", "solid", "swiftui"];
const checkout = resolve(import.meta.dir, "../..");

function runTests(cwd: string, args: string[], env: NodeJS.ProcessEnv) {
  const dir = env.FOREIGN_VIEWS_COVERAGE_DIR;
  if (dir) {
    const run = mkdtempSync(join(dir, "run-"));
    args.push("--coverage", "--coverage-reporter=lcov", "--coverage-dir=" + run,
      "--reporter=junit", "--reporter-outfile=" + join(run, "tests.xml"));
  }
  const result = Bun.spawnSync([process.execPath, ...args], {
    cwd, env: { ...env, FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0" },
    stdout: "inherit", stderr: "inherit",
  });
  if (!result.success) throw Error("Bun tests failed: " + args.slice(0, 2).join(" "));
}

// An explicit .isolated.ts test path is run once, in a fresh module registry.
// Its own report goes beside the parent report, never on top of it.
export function runIsolatedTest(file: string, env: NodeJS.ProcessEnv = {}) {
  runTests(process.cwd(), ["test", resolve(file)], { ...process.env, ...env });
}

function readRun(dir: string) {
  const xml = readFileSync(join(dir, "tests.xml"), "utf8");
  const summary = xml.match(/<testsuites [^>]+>/)?.[0] ?? "";
  const count = (key: string) => Number(summary.match(new RegExp(key + '="(\\d+)"'))?.[1]);
  if (!xml.includes("</testsuites>") || !(count("tests") > count("skipped")) || count("failures") !== 0)
    throw Error("Missing or incomplete Bun test results, or no tests ran in " + dir);
  if (count("skipped")) throw Error("Coverage requires every Bun test to run. Skipped tests: " + count("skipped"));
  return readFileSync(join(dir, "lcov.info"), "utf8");
}

// Only a compiler-erased module may have no line map. Never import an
// untested source file to measure it: that would run its top-level code.
function typeOnly(fileName: string) {
  const result = ts.transpileModule(readFileSync(fileName, "utf8"), {
    fileName, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.Preserve,
      jsx: ts.JsxEmit.ReactJSX, moduleDetection: ts.ModuleDetectionKind.Force, verbatimModuleSyntax: true, removeComments: true },
  });
  return !result.diagnostics?.length && ["", "export {};"].includes(result.outputText.trim());
}

function packageSource(path: string) {
  return /^packages\/[^/]+\/src\/.*\.(?:[cm]?[jt]s|[jt]sx)$/.test(path) && !/\.d\.[cm]?ts$/.test(path);
}

function addReport(root: string, report: string, sources: Map<string, LineMap | undefined>) {
  if (!report.trimEnd().endsWith("end_of_record")) throw Error("Empty or incomplete Bun LCOV report");
  const seen = new Set<string>();
  for (const block of report.trim().split("end_of_record")) {
    if (!block.trim()) continue;
    const source = block.match(/^SF:(.+)$/m)?.[1];
    if (!source) throw Error("Missing source in Bun LCOV report");
    const path = relative(root, resolve(root, source));
    const lines = sources.get(path);
    if (!sources.has(path)) {
      if (packageSource(path)) throw Error("Unknown package source in Bun LCOV: " + path);
      continue;
    }
    if (seen.has(path)) throw Error("Duplicate Bun LCOV record: " + path);
    seen.add(path);
    const hits = new Map<number, boolean>();
    for (const row of block.split(/\r?\n/)) {
      if (!row.startsWith("DA:")) continue;
      const entry = row.match(/^DA:([1-9]\d*),(\d+)$/);
      if (!entry || hits.has(Number(entry[1]))) throw Error("Invalid Bun LCOV line in " + path + ": " + row);
      hits.set(Number(entry[1]), Number(entry[2]) > 0);
    }
    if (hits.size !== Number(block.match(/^LF:(\d+)$/m)?.[1]) ||
      [...hits.values()].filter(Boolean).length !== Number(block.match(/^LH:(\d+)$/m)?.[1]))
      throw Error("Incomplete Bun LCOV line counts: " + path);
    if (lines) {
      // Isolated tests may add hits, never a second denominator or lines
      // from a different version of this source.
      if (lines.size !== hits.size || [...lines.keys()].some(line => !hits.has(line)))
        throw Error("Inconsistent Bun LCOV source lines across runs: " + path);
      for (const [line, hit] of lines) if (hit) hits.set(line, true);
    }
    sources.set(path, hits);
  }
}

export function packageCoverage(root: string, reports: string[]): FileCoverage[] {
  const sources = new Map<string, LineMap | undefined>();
  // Bun.Glob normally skips symlinks, which can hide an entire module.
  for (const pattern of ["packages/*/src", "packages/*/src/**/*"]) {
    for (const path of new Bun.Glob(pattern).scanSync({ cwd: root, dot: true, onlyFiles: false })) {
      const entry = lstatSync(join(root, path));
      if (entry.isSymbolicLink()) throw Error("Ambiguous source symlink in coverage inventory: " + path);
      if (entry.isFile() && packageSource(path)) sources.set(path, undefined);
    }
  }
  for (const report of reports) addReport(root, report, sources);
  return [...sources.keys()].sort().map(path => {
    const lines = sources.get(path) ?? new Map<number, boolean>();
    const missed = [...lines.keys()].filter(line => !lines.get(line)).sort((a, b) => a - b);
    const unloaded = lines.size === 0 && !typeOnly(join(root, path));
    return { path, total: lines.size, covered: lines.size - missed.length, missed, unloaded };
  });
}

function bunCoverage() {
  const dir = mkdtempSync(join(tmpdir(), "foreign-views-coverage-"));
  try {
    runTests(checkout, ["run", "test"], { ...process.env, NODE_ENV: "test", FOREIGN_VIEWS_COVERAGE_DIR: dir });
    return packageCoverage(checkout, readdirSync(dir).map(run => readRun(join(dir, run))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function ranges(lines: number[]) {
  const result: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i];
    while (lines[i + 1] === lines[i] + 1) i++;
    result.push(start === lines[i] ? String(start) : start + "-" + lines[i]);
  }
  return result.join(", ");
}

export function coverageReport(files: FileCoverage[], tsOnly: boolean) {
  const expected = tsOnly ? packages : [...packages, "native"];
  const groups = new Set([...expected, ...files.map(file => file.path.split("/")[1])]);
  const errors: string[] = [];
  const summary: string[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    if (seen.has(file.path)) throw Error("Duplicate coverage for " + file.path);
    seen.add(file.path);
    const missing = file.total - file.covered;
    // LLVM can count multiple uncovered closures at the same location.
    if (!Number.isSafeInteger(file.covered) || !Number.isSafeInteger(file.total) || file.covered < 0 ||
        file.missed.length > missing || (missing && !file.missed.length))
      throw Error("Invalid line counts for " + file.path);
    if (file.unloaded) errors.push(file.path + " — no executable line map. Test this module.");
    if (missing) errors.push(file.path + ":" + ranges(file.missed) + " (" + missing + " missed)");
  }
  for (const name of [...groups].sort().concat("Total")) {
    const group = name === "Total" ? files : files.filter(file => file.path.split("/")[1] === name);
    const total = group.reduce((n, file) => n + file.total, 0);
    const covered = group.reduce((n, file) => n + file.covered, 0);
    const unloaded = group.filter(file => file.unloaded).length;
    if (!total) errors.push(name + " — no executable lines measured");
    let status = "";
    if (unloaded) status = ", incomplete (missing line maps: " + unloaded + ")";
    else if (!total || (name === "Total" && errors.length && covered === total)) status = ", incomplete";
    else if (covered === total) status = ", 100%";
    summary.push(name.padEnd(10) + covered + "/" + total + " lines, " + (total - covered) + " missed" + status);
  }
  return { summary, errors };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== "--ts")) throw Error("Usage: bun run check coverage [--ts]");
  const tsOnly = args[0] === "--ts";
  const files = bunCoverage();
  if (!tsOnly) {
    const { nativeSources } = await import("../../packages/core/src/native-paths");
    const { nativeCoverage } = await import("./coverage-native");
    console.log("Running Swift tests with coverage…");
    const native = await nativeCoverage();
    if (!native.length || native.some(file => !file.path.startsWith(nativeSources + "/") || !file.path.endsWith(".swift")))
      throw Error("Expected Swift production coverage under " + nativeSources);
    files.push(...native);
  }
  const { summary, errors } = coverageReport(files, tsOnly);
  console.log(summary.join("\n"));
  if (errors.length) {
    console.error("Package line coverage requires zero missed lines and complete reports.\n" + errors.join("\n"));
    process.exitCode = 1;
  }
}
