import { $ } from "bun";
import { strict as assert } from "node:assert";
import { cp, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { nativePackage } from "../../../packages/core/src/native-paths";
import { sdkRoot } from "../../cli/project";
import { createProject } from "../../create-app";
import { vendor } from "../../starters/scripts";
import { sample, stageSwiftHost } from "../../../benchmarks/embedded/fixture";
import { visibleTests } from "../verification";

const args = process.argv.slice(2);
const remote = args[0] === "--github";
if (args.length > 1 || (args.length && !remote)) throw Error("Usage: bun run check swift-consumer [--github]");
const source = resolve(sdkRoot, "benchmarks/embedded");
async function githubRevision(): Promise<string> {
  // An extracted archive may sit inside a different project. Do not use
  // the outer project's commit to resolve a public Swift dependency.
  const result = await $`git -C ${sdkRoot} rev-parse --show-toplevel HEAD`.quiet().nothrow();
  const [checkout, revision] = result.text().trim().split("\n");
  if (result.exitCode || checkout !== sdkRoot || !/^[0-9a-f]{40}$/.test(revision ?? ""))
    throw Error("--github requires a Foreign Views Git checkout. Omit --github to test the vendored SDK from a source archive.");
  return revision;
}
const head = remote ? await githubRevision() : undefined;
const scratch = await mkdtemp(join(tmpdir(), "independent swift host "));
const repo = "https://github.com/851-labs/foreign-views.git";

try {
  const original = await createProject(join(scratch,"original","Sample"), "appkit");
  for (const path of ["foreign-views.json","native","host"])
    await cp(join(source,path),join(original,path), {recursive:true});
  for (const path of ["embedded.ts","panel.ts"])
    await cp(join(source,path),join(original,"src",path));
  await rm(join(original,"native/ForeignViews.generated.swift"));
  const project = join(scratch, "Sample");
  await rename(original, project);
  await $`bun install --ignore-scripts --offline`.cwd(project).quiet();
  await $`bun run modules --swift`.cwd(project).quiet();
  await $`bun run modules --check --swift`.cwd(project).quiet();
  for (const [file, fixture] of [
    ["native/ForeignViews.generated.swift", "native/ForeignViews.generated.swift"],
    ["src/foreign-views.generated.ts", "foreign-views.generated.ts"],
  ]) {
    assert.equal(await Bun.file(join(project,file)).text(), await Bun.file(join(source,fixture)).text(), file);
  }
  await $`bun run check`.cwd(project).quiet();
  await $`bun run embed src/embedded.ts Counter.js`.cwd(project).quiet();
  const manifest = await Bun.file(join(source,"Package.swift")).text();

  // Use a vendored local path by default. The network check pins the exact
  // immutable revision and starts with an empty SwiftPM repository cache.
  async function test(name: string, swift: string) {
    const consumer = join(scratch,name);
    for (const path of ["native","host"])
      await cp(join(project,path),join(consumer,path), {recursive:true});
    await Bun.write(join(consumer,"Package.swift"),swift);
    await $`swift build --cache-path ${join(scratch,"cache")} -c release --product SwiftHost`
      .cwd(consumer).env({ ...process.env, GIT_TERMINAL_PROMPT:"0" });
    const app = join(scratch, name + ".app");
    const executable = await stageSwiftHost(app,join(consumer,".build/release/SwiftHost"),join(project,"Counter.js"));
    await $`codesign --verify --deep --strict ${app}`;
    if (name === "Git") {
      const lock = await Bun.file(join(consumer, "Package.resolved")).json();
      assert(lock.pins.some((p: any) => p.identity === "foreign-views" && p.state.revision === head));
    }
    await rm(consumer, {recursive:true});
    return executable;
  }
  const dependency = join("../Sample", vendor, nativePackage);
  const local = await test("Local", manifest.replace('"../.."', JSON.stringify(dependency)));
  const git = head ? await test("Git", manifest
    .replace('.package(name: "ForeignViews", path: "../..")', '.package(url: "' + repo + '", revision: "' + head + '")')
    .replaceAll('package: "ForeignViews"', 'package: "foreign-views"')) : undefined;
  await rm(project, {recursive:true});
  process.env.FOREIGN_VIEWS_OFFSCREEN = visibleTests() ? "0" : "1";
  const result = sample(local, "Swift");
  console.log("Moved Swift host ·", result.count, "actions ·",result.bridge.bytes,"bytes");
  if (git) {
    assert.equal(sample(git,"Swift").bridge.bytes, result.bridge.bytes);
    console.log("Verified the same control with the public package at", head);
  }
} finally { await rm(scratch, { recursive:true, force:true }); }
