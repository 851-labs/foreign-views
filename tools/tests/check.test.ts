import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { checkPlan } from "../check/run";
import { suites } from "../check/suites";

const root = resolve(import.meta.dir, "../..");
const cli = "tools/check/run.ts";
const debug = ["run", "--cwd", "packages/native", "build"];
const tiny = ["run", "build", "--project", "benchmarks/bundle-size/TinyWindow"];
const size = "tools/check/release/size.ts";

test("the default gate checks generated sources, types, both languages and both tiny bundles in order", () => {
  expect(checkPlan([])).toEqual([
    ["tools/cli/schema.ts", "--check"],
    ["tools/catalog.ts", "--check"],
    ["tools/cli/modules.ts", "--check"],
    ["tools/cli/modules.ts", "--check", "benchmarks/mail", "benchmarks/mail/frames"],
    ["tools/cli/modules.ts", "--check", "--swift", "benchmarks/embedded"],
    ["--no-install", "tsc", "--noEmit"],
    ["tools/check/coverage.ts"],
    tiny, [...tiny, "--jsc"], [size, "--tiny"],
  ]);
});

test("release checks build each requested runtime once and never rewrite budgets", () => {
  const release = ["run", "build", "--all"];
  const bundles = "tools/check/release/bundles.ts";
  expect(checkPlan(["size"])).toEqual([tiny, [...tiny, "--jsc"], [size, "--tiny"]]);
  expect(checkPlan(["size", "--all"])).toEqual([
    ["test", "./tools/tests/bundle-size.test.ts", "./tools/tests/native-features.test.ts",
      "./tools/tests/native-lazy.test.ts", "./tools/tests/panel-host.test.ts"],
    release, [...release, "--jsc"], tiny, [...tiny, "--jsc"], [size],
  ]);
  expect(checkPlan(["bundles"])).toEqual([release, [bundles]]);
  expect(checkPlan(["jsc"])).toEqual([[...release, "--jsc"], [bundles, "--jsc"]]);
  expect(checkPlan(["embedded"])).toEqual([["run", "build", "swatchbook"], ["tools/check/release/embedded.ts"]]);
});

test("named suites share a single host build where required and forward only supported options", () => {
  const hosts = new Set(["docs", "native", "loop", "controls", "initializers", "pickers", "modules",
    "refresh", "solid-refresh", "appkit-refresh", "static", "mail", "inspector"]);
  for (const { name, source } of suites) {
    const plan = checkPlan([name]);
    if (!["size", "jsc"].includes(name))
      expect(plan.at(-1)).toEqual(name === "docs" ? [source, "--windows"] : [source]);
    expect(plan.filter(step => step[1] === "--cwd")).toEqual(hosts.delete(name) ? [debug] : []);
  }
  expect(hosts.size).toBe(0);
  expect(checkPlan(["coverage", "--ts"])).toEqual([["tools/check/coverage.ts", "--ts"]]);
  expect(checkPlan(["projects", "--swiftui"])).toEqual([["tools/check/release/projects.ts", "--swiftui"]]);
  expect(checkPlan(["swift-consumer", "--github"])).toEqual([["tools/check/release/swift-consumer.ts", "--github"]]);
  for (const args of [["--binding-rounds", "17"], ["--binding-rounds=2"]])
    expect(checkPlan(["modules", ...args])).toEqual([debug, ["tools/check/native/modules.ts", ...args]]);
});

test("unknown suites, misplaced flags, arbitrary roles and invalid round counts are rejected", () => {
  for (const name of ["", "constructor", "__proto__", "../file.ts", "swiftui-projects", "size:all", "--ts"])
    expect(() => checkPlan([name])).toThrow("bun run check --list");
  for (const args of [["size", "--update"], ["size", "--all", "--update"], ["projects", "--github"],
    ["coverage", "--ts", "--ts"], ["docs", "--windows"], ["loop", "worker"], ["modules", "--binding-rounds"],
    ["modules", "--binding-rounds=2", "4"], ["modules", "--binding-rounds", "3", "--flag"]])
    expect(() => checkPlan(args)).toThrow("Usage: bun run check " + args[0]);
  for (const value of ["", "0", "-1", "1.5", "1e2", "9007199254740992", "2; echo unexpected"])
    expect(() => checkPlan(["modules", "--binding-rounds=" + value])).toThrow("--binding-rounds N");
});

test("help and list describe the same 24 runnable suites", async () => {
  expect(new Set(suites.map(s => s.name)).size).toBe(24);
  for (const option of ["--list", "--help", "-h"]) {
    const child = Bun.spawnSync([process.execPath, join(root, cli), option], { cwd: import.meta.dir });
    expect(child.exitCode).toBe(0);
    const menu = child.stdout.toString();
    expect(menu).toContain("bun run check [suite]");
    for (const { name, group, usage, source } of suites) {
      expect(menu.split("\n").find(line => line.startsWith(group))).toContain((name + " " + usage).trim());
      expect(await Bun.file(join(root, source)).exists()).toBe(true);
    }
  }
});

test("the runner validates first, stops on the first failure and reuses only its own successful build", () => {
  // A separate checkout with reporting stubs makes every path safe to execute.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "check cli ")));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const run = (args: string[], status = 0) => Bun.spawnSync([process.execPath, join(dir, cli), ...args], {
    cwd: import.meta.dir,
    env: { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0",
      FV_NATIVE_DEBUG_BUILT: "stale", FOREIGN_VIEWS_DEVELOPMENT_LIBRARY: "stale.dylib",
      PACKAGE_RESOURCE_BUNDLE_PATH: "stale.bundle", BUILD_STATUS: String(status) },
  });
  try {
    for (const path of [cli, "tools/check/suites.ts", "tools/check/verification.ts", "packages/core/src/native-paths.ts"])
      write(path, readFileSync(join(root, path), "utf8"));
    write("tools/cli/schema.ts", "process.exit(17)");
    write("packages/native/package.json", JSON.stringify({ scripts: { build: "bun probe.ts" } }));
    const probe = "const env = process.env; console.log(JSON.stringify([process.cwd(), env.FV_NATIVE_DEBUG_BUILT," +
      "env.FOREIGN_VIEWS_OFFSCREEN, env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY, env.PACKAGE_RESOURCE_BUNDLE_PATH]));";
    write("packages/native/probe.ts", probe + "process.exit(Number(process.env.BUILD_STATUS))");
    write("tools/check/native/host.ts", probe + "process.exit(37)");

    for (const [name, option, usage] of [["size", "--help", " [--all]"], ["native", "-h", ""],
      ["modules", "--help", " [--binding-rounds N]"]]) {
      const child = run([name, option]);
      expect(child.exitCode).toBe(0);
      expect(child.stdout.toString().split("\n")[0]).toBe("Usage: bun run check " + name + usage);
    }
    for (const args of [["siz", "--help"], ["native", "--list"], ["size", "--help", "--typo"], ["native", "-hh"]]) {
      const child = run(args);
      expect(child.exitCode).toBe(1);
      expect(child.stdout.toString()).toBe("");
    }
    expect(run([]).exitCode).toBe(17);
    const invalid = run(["native", "other"]);
    expect(invalid.exitCode).toBe(1);
    expect(invalid.stdout.toString()).toBe("");
    const failed = run(["native"], 23);
    const path = join(dir, "packages/native");
    expect(failed.exitCode).toBe(23);
    expect(JSON.parse(failed.stdout.toString())).toEqual([path, null, "1", null, null]);
    const success = run(["native"]);
    expect(success.exitCode).toBe(37);
    expect(success.stdout.toString().trim().split("\n").map(line => JSON.parse(line)))
      .toEqual([[path, null, "1", null, null], [dir, path, "1", null, null]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
