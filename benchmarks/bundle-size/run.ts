// Reproduce the current columns of docs/standalone.md. Keep the full-host
// control in a separate directory so a comparison never replaces a thin app.
import { strict as assert } from "node:assert";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { $ } from "bun";
import { buildApplication } from "../../tools/cli/release/release";
import { measureBundle, measureBytes } from "../../tools/check/release/bundle-size";
import { checkWindow } from "../../tools/check/window-check";
import { buildReference } from "./reference";

process.chdir(resolve(import.meta.dir, "../.."));
process.env.FOREIGN_VIEWS_OFFSCREEN = "1";
const scratch = await realpath(await mkdtemp(join(tmpdir(), "fv-size-")));
try {
  const results: Record<string, { bun: number; jsc: number; swift: number }> = {};
  await $`bun tools/cli/schema.ts --check`;
  await $`swift tools/cli/release/Icons.swift waveform mail`;
  for (const name of ["TinyWindow", "Mail Demo"]) {
    const tiny = name === "TinyWindow";
    const dir = tiny ? join(import.meta.dir, "TinyWindow") : "apps/mail";
    const icon = join(scratch, name + ".icns");
    await $`iconutil -c icns .build/${tiny ? "waveform" : "mail"}.iconset -o ${icon}`;
    let swift = 0;
    const trees: number[][] = [];
    for (const allNative of tiny ? [false, true] : [false]) {
      const row = allNative ? name + " --all-native" : name;
      const sizes = { bun: 0, jsc: 0, swift: 0 };
      for (const runtime of ["bun", "jsc"] as const) {
        const jsc = runtime === "jsc";
        const app = join(scratch, runtime, row, name + ".app");
        const id = "local.foreign-views." + (tiny ? "project.TinyWindow" : "mail") + (jsc ? ".jsc" : "");
        await buildApplication({ name, dir, id, app, icon, jsc, allNative });
        await $`codesign --verify --strict --deep ${app}`;
        const exe = join(app, "Contents/MacOS", name);
        const host = jsc ? exe : join(app, "Contents/Frameworks/libForeignViewsNative.dylib");
        const links = (await $`otool -L ${host}`.quiet()).text();
        for (const framework of ["WebKit", "MetalKit", "Metal"])
          assert.equal(links.includes("/" + framework + ".framework/"), allNative, row + " " + framework);
        await checkWindow([exe], { cwd: scratch }, async ({ commits }) => {
          trees.push([commits[0].nodes, commits[0].bytes]);
        });
        sizes[runtime] = measureBundle(runtime + "/" + name, app).total;
        if (!swift) {
          const native = await buildReference(app, join(scratch, "swift"));
          await $`codesign --verify --strict --deep ${native}`;
          swift = measureBytes(native);
        }
        if (allNative) assert(sizes[runtime] > results[name][runtime], runtime + " label should shrink");
      }
      results[row] = { ...sizes, swift };
    }
    for (const tree of trees) assert.deepEqual(tree, trees[0], name + " renders the same initial tree");
  }
  console.log("Bytes in signed applications");
  console.table(results);
  await Bun.write(".build/bench/sizes.json", JSON.stringify(results, null, 2) + "\n");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
