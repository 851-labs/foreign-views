import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { arch, cpus, tmpdir, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { pair, prepare } from "./build";
import { after, before, order, summarize, variants, type Pair } from "./study";

process.chdir(resolve(import.meta.dir, "../.."));
process.env.FOREIGN_VIEWS_OFFSCREEN = "1";
delete process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY;
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--smoke")) throw Error("Usage: bun run bench desktop [--smoke]");
const smoke = args.length > 0;
assert(process.platform === "darwin" && arch() === "arm64", "This comparison targets Apple silicon");
const command = (cmd: string, ...flags: string[]) => execFileSync(cmd, flags, { encoding: "utf8", stdio: "pipe" }).trim();
const power = () => command("pmset", "-g", "batt").split("\n")[0].match(/'(.+)'/)?.[1] ?? "unknown";
const tracked = ["packages", "bun.lock", "tools", "Info.plist", "LICENSE", "package.json", "tsconfig.json", "apps/pulse", "apps/pulse-solid",
  "benchmarks/pulse/Reference.swift", "benchmarks/compare-apps.ts", "benchmarks/cli.ts", "benchmarks/desktop"];
const revision = () => command("git", "rev-parse", "HEAD");
const dirty = () => !!command("git", "status", "--porcelain", "--", ...tracked);
const output = ".build/bench/desktop" + (smoke ? "-smoke" : "") + ".json";
const stage = await realpath(await mkdtemp(join(tmpdir(), "fv-pulse-")));
try {
  const started = new Date().toISOString();
  const git = { commit: revision(), modified: dirty() };
  if (!smoke && git.modified) throw Error("Commit the comparison inputs first. Use --smoke for development.");
  console.log("Preparing pinned dependencies and validating Pulse offscreen.");
  const dependencies = await prepare(stage);
  const environment = {
    chip: command("sysctl", "-n", "machdep.cpu.brand_string"), arch: arch(), cpus: cpus().length, ramBytes: totalmem(),
    macOS: command("sw_vers", "-productVersion"), build: command("sw_vers", "-buildVersion"),
    sdk: command("xcrun", "--sdk", "macosx", "--show-sdk-version"), swift: command("swift", "--version").split("\n")[0],
    rust: command("rustc", "--version"), cargo: command("cargo", "--version"), bun: Bun.version,
    react: require("react/package.json").version, solid: require("solid-js/package.json").version, ...dependencies,
  };
  const controls = new Map<string, number[]>();
  const warmup: Pair[] = [], rounds: Pair[][] = [], powerSources: string[] = [];
  for (let i = -1; i < (smoke ? 0 : variants.length); i++) {
    const label = i === -1 ? "Qualification" : "Round " + (i + 1);
    powerSources.push(power());
    const data: Pair[] = [];
    for (const variant of order(i === -1 ? variants.length - 1 : i)) {
      console.log("\n" + label + " · " + variant);
      const row = await pair(stage, variant, controls, i === -1);
      console.log(`Verified ${variant} · ${row.appBytes} bytes · ${row.cleanMs.toFixed(0)} / ${row.rebuildMs.toFixed(0)} ms`);
      data.push(row);
    }
    assert.equal(controls.size, 2);
    const [nodes, bytes] = controls.get(before)!;
    assert.deepEqual(controls.get(after), [nodes, bytes + after.length - before.length]);
    if (i === -1) warmup.push(...data);
    else rounds.push(data);
    const sample = {
      version: 1, started, finished: new Date().toISOString(), git, environment, powerSources,
      fixture: { width: 826, height: 446, pads: 64, before, after, initialFVPackets: Object.fromEntries(controls) },
      warmup, rounds,
    };
    // A partial file can aid debugging, but never replaces a complete study.
    await Bun.write(output + ".partial", JSON.stringify(sample, null, 2) + "\n");
    if (!smoke && i !== variants.length - 1) continue;
    if (!smoke) assert(!dirty() && revision() === git.commit, "Comparison inputs or revision changed during measurement");
    const summary = smoke ? undefined : summarize(rounds);
    await Bun.write(output, JSON.stringify({ ...sample, summary }, null, 2) + "\n");
    await rm(output + ".partial");
    if (summary) console.table(summary.map(({ label, appBytes, zipBytes, cleanMs, rebuildMs }) => ({
      label, appBytes: appBytes.median, zipBytes: zipBytes.median,
      cleanMs: Math.round(cleanMs.median), rebuildMs: Math.round(rebuildMs.median),
    })));
    console.log("Saved", output);
  }
} finally {
  await rm(stage, { force: true, recursive: true });
}
