import { resolve } from "node:path";
import { nativePackage } from "../../packages/core/src/native-paths";
import { suites } from "./suites";
import { visibleTests } from "./verification";

const root = resolve(import.meta.dir, "../..");
const debugBuild = ["run", "--cwd", nativePackage, "build"];
const build = (...args: string[]) => ["run", "build", ...args];
const tiny = ["--project", "benchmarks/bundle-size/TinyWindow"];

function help() {
  const groups = new Map<string, string[]>();
  for (const { group, name, usage } of suites) {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push((name + " " + usage).trim());
  }
  console.log("Usage: bun run check [suite] [options]\n" +
    "With no suite, check generated files, types, package coverage and TinyWindow sizes.\n");
  for (const [group, names] of groups) console.log(group.padEnd(13) + names.join(", "));
}

function suiteFor(name: string) {
  const suite = suites.find(s => s.name === name);
  if (!suite) throw Error("Unknown check suite: " + name + ". Run bun run check --list.");
  return { ...suite, command: ("Usage: bun run check " + name + " " + suite.usage).trim() };
}

function bindingRounds(args: string[]) {
  const value = args.length === 1 ? args[0].match(/^--binding-rounds=(\d+)$/)?.[1]
    : args.length === 2 && args[0] === "--binding-rounds" ? args[1] : undefined;
  return value && /^\d+$/.test(value) && Number.isSafeInteger(+value) && +value > 0;
}

// Validate the whole request before building or starting a host. Each step
// contains only arguments to Bun, never a shell command or a user-supplied path.
export function checkPlan([name, ...args]: string[]): string[][] {
  if (name === undefined) return [
    ["tools/cli/schema.ts", "--check"],
    ["tools/catalog.ts", "--check"],
    ["tools/cli/modules.ts", "--check"],
    ["tools/cli/modules.ts", "--check", "benchmarks/mail", "benchmarks/mail/frames"],
    ["tools/cli/modules.ts", "--check", "--swift", "benchmarks/embedded"],
    ["--no-install", "tsc", "--noEmit"],
    ...checkPlan(["coverage"]),
    ...checkPlan(["size"]),
  ];

  const { source, flag, command, debug } = suiteFor(name);
  if (args.length && !(name === "modules" ? bindingRounds(args) : flag && args.length === 1 && args[0] === flag))
    throw Error(command);

  if (name === "size") {
    const all = args.length > 0;
    const releases = all ? [
      ["test", "./tools/tests/bundle-size.test.ts", "./tools/tests/native-features.test.ts",
        "./tools/tests/native-lazy.test.ts", "./tools/tests/panel-host.test.ts"],
      build("--all"), build("--all", "--jsc"),
    ] : [];
    return [...releases, build(...tiny), build(...tiny, "--jsc"), all ? [source] : [source, "--tiny"]];
  }
  if (name === "embedded") return [build("swatchbook"), [source]];
  if (name === "bundles" || name === "jsc") {
    const runtime = name === "jsc" ? ["--jsc"] : [];
    return [build("--all", ...runtime), [source, ...runtime]];
  }
  const check = name === "docs" ? [source, "--windows"] : [source, ...args];
  return debug ? [debugBuild, check] : [check];
}

function run(args: string[]) {
  if (args.length === 1 && ["--help", "-h", "--list"].includes(args[0])) {
    help();
    return 0;
  }
  if (args.length === 2 && ["--help", "-h"].includes(args[1])) {
    const { command, hint } = suiteFor(args[0]);
    console.log(command);
    if (hint) console.log(hint);
    return 0;
  }
  const env: NodeJS.ProcessEnv = { ...process.env, FOREIGN_VIEWS_OFFSCREEN: visibleTests() ? "0" : "1" };
  // Never verify against a host or resource bundle inherited from another project.
  delete env.FV_NATIVE_DEBUG_BUILT;
  delete env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY;
  delete env.PACKAGE_RESOURCE_BUNDLE_PATH;
  for (const step of checkPlan(args)) {
    const result = Bun.spawnSync([process.execPath, ...step], {
      cwd: root, env, stdin: "inherit", stdout: "inherit", stderr: "inherit",
    });
    if (!result.success) return result.exitCode || 1;
    // A suite may start several dev workers. Only this checkout's host is ready.
    if (step === debugBuild) env.FV_NATIVE_DEBUG_BUILT = resolve(root, nativePackage);
  }
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
