import { expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { benchmarks } from "../../benchmarks/cli";

const root = resolve(import.meta.dir, "../..");
const cli = "benchmarks/cli.ts";
function run(checkout: string, ...args: string[]) {
  return Bun.spawnSync([process.execPath, join(checkout, cli), ...args], {
    cwd: import.meta.dir, stderr: "pipe",
    env: { ...process.env, NODE_ENV: "development", FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0" },
  });
}

test("benchmark help lists every runner and shows dedicated display requirements without launching", async () => {
  for (const option of ["--list", "--help"]) {
    const menu = run(root, option);
    expect(menu.exitCode).toBe(0);
    for (const [name, suite] of Object.entries(benchmarks)) {
      expect(menu.stdout.toString()).toContain(["bun run bench", name, suite.usage].filter(Boolean).join(" ") + "\n");
      expect(await Bun.file(join(root, suite.source)).exists()).toBe(true);
    }
  }
  const pulse = run(root, "pulse", "--help");
  expect(pulse.exitCode).toBe(0);
  expect(pulse.stdout.toString()).toContain("--frames");
  expect(pulse.stdout.toString()).toContain("dedicated display");
});

test("only named suites and their supported options are accepted", () => {
  for (const name of ["constructor", "__proto__", "../outside.ts", "pulse:frames", "--smoke"]) {
    const child = run(root, name);
    expect(child.exitCode).toBe(1);
    expect(child.stderr.toString()).toContain("bun run bench --list");
  }
  for (const args of [["launch", "--frames"], ["pulse", "--smok"], ["mail", "--rounds=0"],
    ["embedded", "--rounds=101"], ["desktop", "--smoke; echo unexpected"]]) {
    const child = run(root, ...args);
    expect(child.exitCode).toBe(1);
    expect(child.stderr.toString()).toContain("bun run bench " + args[0]);
  }
});

test("benchmark dispatch preserves arguments, working directory, environment and exit status", () => {
  // Use a checkout with reporting stubs so even a full command never starts a build or takes focus.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "bench cli ")));
  try {
    mkdirSync(join(dir, "benchmarks"));
    copyFileSync(join(root, cli), join(dir, cli));
    const cases: [string[], string][] = [
      [[], "run.tsx"], [["compare"], "compare.ts"], [["static"], "static/run.ts"],
      [["paging"], "paging.ts"], [["edits"], "edits.ts"], [["recycling"], "recycling.tsx"],
      [["size"], "bundle-size/run.ts"], [["desktop", "--smoke"], "desktop/run.ts"],
      [["launch", "--jsc", "--smoke"], "launch/run.ts"],
      [["pulse", "--frames", "--smoke", "--jsc"], "pulse/run.ts"],
      [["mail", "--rounds=1", "--frames"], "mail/run.ts"],
      [["embedded", "--settled", "--frames", "--rounds=100"], "embedded/run.ts"],
    ];
    for (const [args, file] of cases) {
      const target = join(dir, "benchmarks", file);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, `console.log(JSON.stringify([import.meta.path, process.cwd(), process.env.NODE_ENV,
        process.env.FOREIGN_VIEWS_OFFSCREEN, process.env.FOREIGN_VIEWS_VISIBLE_TESTS, ...process.argv.slice(2)]));
        process.exitCode = 17;`);
      const child = run(dir, ...args);
      expect(child.exitCode, child.stderr.toString()).toBe(17);
      const mode = ["desktop", "size"].includes(args[0]) ? "development" : "production";
      expect(JSON.parse(child.stdout.toString())).toEqual([target, dir, mode, "1", "0", ...args.slice(1)]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
