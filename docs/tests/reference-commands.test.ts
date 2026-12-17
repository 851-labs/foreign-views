import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { nativePackage } from "../../packages/core/src/native-paths";
import { commandPages } from "../scripts/reference/commands";
import { origin } from "../src/site";
import { memberId, pageId, type ApiPage } from "../src/reference/model";
import { targets } from "../../tools/targets";

const root = resolve(import.meta.dir, "../..");
const read = (path: string) => readFile(join(root, path), "utf8");
const list = (page: ApiPage) => page.sections.flatMap(section => section.entries);
const pages = await commandPages();
const [checkout, project, checks, benchmarks, docs] = pages;

test("commands cover the right package scripts with unique anchors and working sources", async () => {
  expect(await commandPages()).toEqual(pages);
  const scripts = JSON.parse(await read("package.json")).scripts;
  const ids = new Set<string>();
  const links: string[] = [];
  for (const page of pages) {
    expect(page.group).toBe("Commands");
    const id = pageId(page.path);
    ids.add(id);
    const keys = page.sections.flatMap(s => [s.key, ...s.entries.map(e => e.key)]);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of list(page)) {
      ids.add(memberId(id, entry.key));
      expect(entry.key).toMatch(/^[\w-]+$/);
      expect(await Bun.file(join(root, entry.source!)).exists()).toBe(true);
      expect(entry.summary.trim()).not.toBe("");
      expect(entry.examples?.length).toBeGreaterThan(0);
      for (const example of entry.examples!) {
        expect(example.language).toBe("sh");
        expect(example.title).toStartWith(page === project ? "Generated project" :
          page === docs && entry.key === "test" ? "docs/" : "SDK checkout");
        expect(example.note?.length).toBeGreaterThan(15);
        if (entry.role !== "Publishes") expect(example.code).toContain(entry.name);
      }
      if (page !== project && page !== docs && entry.name.startsWith("bun run ") && entry.source !== "package.json")
        expect(scripts[entry.name.slice(8)]).toContain(entry.source!);
    }
    for (const link of [...(page.links ?? []), ...list(page).flatMap(e => e.links ?? [])]) {
      if ("id" in link && link.id.startsWith("api-cli-")) links.push(link.id);
      if ("source" in link) expect(await Bun.file(join(root, link.source)).exists()).toBe(true);
    }
  }
  for (const id of links) expect(ids.has(id), id).toBe(true);
  expect(list(checks).find(e => e.key === "check-size-all")!.name).toBe("bun run check:size:all");
  expect(list(checkout).find(e => e.key === "build-native")!.role).toBe("Terminal");
  expect(list(checks).find(e => e.key === "test-native")!.role).toBe("Offscreen");
  expect(list(checks).find(e => e.key === "check-coverage")).toMatchObject({
    role: "Offscreen", signature: "bun run check:coverage [--ts]", source: "tools/coverage.ts",
  });
  expect(scripts.check).toContain("bun run check:coverage");
  for (const name of Object.keys(targets)) {
    const demo = list(checkout).find(e => e.key === name)!;
    expect(demo.role).toBe("Opens a window");
    expect(scripts[name]).toBe("bun run tools/build.ts " + name + " --open");
  }
});

test("a new script, changed wrapper, missing option or undocumented option fails generation", async () => {
  const change = (path: string, from: string, to: string) => commandPages(async file => {
    const text = await read(file);
    return file === path ? text.replace(from, to) : text;
  });
  await expect(change("package.json", '"scripts": {', '"scripts": {"future": "bun tools/future.ts",'))
    .rejects.toThrow("Undocumented checkout command future");
  await expect(change("tools/create-app.ts", "scripts: {", 'scripts: { future: "bun tools/future.ts",'))
    .rejects.toThrow("Undocumented starter command future");
  await expect(change("package.json", "bun run --cwd docs build", "bun run --cwd docs export"))
    .rejects.toThrow("Changed docs shortcut docs:build");
  await expect(change("package.json", "bun run --cwd " + nativePackage + " build", "swift build"))
    .rejects.toThrow("Changed Swift workspace shortcut build:native");
  await expect(change(nativePackage + "/package.json", "swift test --no-parallel", "swift test"))
    .rejects.toThrow("Changed Swift workspace shortcut test:native");
  // The option still appears in help strings and usages. Its parser entry is gone.
  await expect(change("tools/swiftui.ts", 'form:{type:"string"},', ""))
    .rejects.toThrow("Stale command flag tools/swiftui.ts --form");
  await expect(change("tools/build.ts", '"--jsc", ', ""))
    .rejects.toThrow("Stale command flag tools/build.ts --jsc");
  await expect(change("tools/build.ts", 'const flags = [', 'const flags = ["--future", '))
    .rejects.toThrow("Undocumented command flag tools/build.ts --future");
  await expect(change("benchmarks/mail/run.ts", 'startsWith("--rounds=")', 'startsWith("--count=")'))
    .rejects.toThrow("Stale command flag benchmarks/mail/run.ts --rounds");
});

// These commands only create temporary source fixtures, inspect declarations
// or compile a JS panel. Never run arbitrary documentation snippets as shell.
function run(args: string[], cwd = root) {
  return Bun.spawnSync([process.execPath, ...args], {
    cwd, env: { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0" },
  });
}

test("the real starter CLI accepts all adapter choices with and without SwiftUI and supplies the documented scripts", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fv command projects "));
  const commands = list(project).map(entry => entry.name.slice(8)).sort();
  const create = (...args: string[]) => run(["tools/create-app.ts", ...args]);
  try {
    for (const adapter of ["appkit", "react", "solid"]) for (const reading of [false, true]) {
      const path = join(dir, (reading ? "Reading-" : "Counter-") + adapter);
      const made = create(path, "--" + adapter, ...(reading ? ["--swiftui"] : []));
      expect(made.exitCode, made.stderr.toString()).toBe(0);
      const { scripts } = await Bun.file(join(path, "package.json")).json();
      expect(Object.keys(scripts).sort()).toEqual(commands);
      expect(scripts.build).toBe("bun vendor/foreign-views/tools/build.ts --project . --dist" + (adapter === "solid" ? " --solid" : ""));
      expect(scripts.dev).toEndWith("tools/dev.ts src/App." + (adapter === "appkit" ? "ts" : "tsx"));
      if (!reading) expect(scripts.dev).toStartWith("swift build --package-path vendor/foreign-views/" + nativePackage + " && ");
      expect(await Bun.file(join(path, "vendor/foreign-views", nativePackage, "Package.swift")).exists()).toBeTrue();
      expect(scripts.check).toBe("tsc --noEmit && bun test ./tests");
      expect(scripts.modules).toEndWith("tools/modules.ts ./");
      for (const name of ["appkit", "swiftui", "embed"]) expect(scripts[name]).toEndWith("/tools/" + name + ".ts");
      expect(await Bun.file(join(path, "foreign-views.json")).exists()).toBe(reading);
    }
    const plain = join(dir, "Default");
    expect(create(plain).exitCode).toBe(0);
    expect(await Bun.file(join(plain, "src/App.ts")).exists()).toBe(true);
    expect(await read("tools/starter.ts")).toContain("bun install --ignore-scripts");
    expect(create(join(dir, "Bad"), "--react", "--solid").exitCode).not.toBe(0);
    expect(create(join(dir, "Bad"), "--swiftui", "--swiftui").exitCode).not.toBe(0);
    expect(create(join(dir, "Reading-react")).exitCode).not.toBe(0);
    expect(create(join(dir, "1counter")).exitCode).not.toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 15_000);

test("checkout examples resolve SidebarItem, verify both binding languages and emit an embedded panel", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fv panel command "));
  const args = (key: string) => list(checkout).find(e => e.key === key)!.examples![0].code.split(" ").slice(3);
  try {
    const lookup = run(["tools/describe.ts", ...args("describe")]);
    expect(lookup.exitCode, lookup.stderr.toString()).toBe(0);
    expect(JSON.parse(lookup.stdout.toString()).handlers.onExpandedChange).toBeDefined();
    const modules = run(["tools/modules.ts", ...args("modules")]);
    expect(modules.exitCode, modules.stderr.toString()).toBe(0);
    const panel = args("embed");
    panel[1] = join(dir, "Panel.js");
    const embed = run(["tools/embed.ts", ...panel]);
    expect(embed.exitCode, embed.stderr.toString()).toBe(0);
    expect(await Bun.file(panel[1]).text()).toContain("__foreignPanel");
    expect(run(["tools/embed.ts", panel[0], join(dir, "Wrong.ts")]).exitCode).not.toBe(0);
    expect(run(["tools/describe.ts", "SidebarItem", "--all"]).exitCode).not.toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("every visible benchmark opts in explicitly and verification examples stay offscreen", async () => {
  const gate = await read("tools/verification.ts");
  expect(gate).toContain('env.FOREIGN_VIEWS_VISIBLE_TESTS === "1" && env.FOREIGN_VIEWS_OFFSCREEN !== "1"');
  const scripts = JSON.parse(await read("package.json")).scripts;
  for (const entry of list(benchmarks)) {
    const source = await read(entry.source!);
    const display = /^requireDisplay\(/m.test(source);
    expect(entry.role === "Dedicated display", entry.name).toBe(display);
    const code = entry.examples![0].code;
    expect(code.startsWith("FOREIGN_VIEWS_VISIBLE_TESTS=1 "), entry.name).toBe(display);
    if (entry.name.endsWith(":frames")) expect(scripts[entry.name.slice(8)]).toEndWith(" --frames");
  }
  for (const entry of [...list(checkout), ...list(project), ...list(checks)]) {
    const code = entry.examples![0].code;
    expect(code).not.toContain("FOREIGN_VIEWS_VISIBLE_TESTS=1");
    if (entry.role === "Offscreen") expect(code).toStartWith("FOREIGN_VIEWS_OFFSCREEN=1 ");
    if (entry.name === "bun run dev") expect(entry.role).toBe("Opens a window");
  }
});

test("the docs release is marked as production and the copyable example is a local Wrangler dry run", async () => {
  const release = list(docs).find(e => e.key === "docs-deploy")!;
  const worker = JSON.parse(await read("docs/wrangler.jsonc"));
  expect(release.role).toBe("Publishes");
  expect(release.summary).toContain(worker.name);
  expect(worker.workers_dev).toBe(true);
  expect(worker.preview_urls).toBe(true);
  expect(worker.routes).toContainEqual({ pattern: new URL(origin).hostname, custom_domain: true });
  expect(release.details?.join(" ")).toContain(new URL(origin).hostname);
  expect(release.details?.join(" ")).toContain("public version URL");
  expect(worker.assets.directory).toBe("./dist/client");
  expect(JSON.parse(await read("docs/package.json")).scripts.deploy).toContain("wrangler deploy");
  const example = release.examples![0].code;
  expect(example).not.toContain("docs:deploy");
  expect(example).toEndWith("wrangler deploy --dry-run)");
  const parser = await readFile(require.resolve("wrangler"), "utf8");
  const deploy = parser.match(/sharedDeployVersionsArgs = \{([\s\S]*?)\n\s*\};/)?.[1];
  expect(deploy).toMatch(/"dry-run":\s*\{[^}]*type:\s*"boolean"/);
});
