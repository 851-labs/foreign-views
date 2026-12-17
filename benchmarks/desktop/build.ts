import { $ } from "bun";
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { copyFile, cp, mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { measureBytes } from "../../tools/check/release/bundle-size";
import { buildApplication } from "../../tools/cli/release/release";
import { checkWindow } from "../../tools/check/window-check";
import * as electron from "./electron/build";
import * as swift from "./swift/build";
import * as tauri from "./tauri/build";
import { after, before, edit, type Pair, type Variant } from "./study";

const root = resolve(import.meta.dir, "../..");
const license = join(root, "LICENSE");
const erase = (dir: string) => rm(dir, { force: true, recursive: true });
const bytes = (file: string) => Bun.file(file).size;
const pulse = (app: string) => join(app, "Contents/MacOS/Pulse");

export async function prepare(scratch: string) {
  const icon = join(scratch, "AppIcon.icns");
  await $`bun tools/cli/schema.ts --check`;
  await $`bun test ./apps/pulse/tests`;
  await $`swift tools/cli/release/Icons.swift pulse`;
  await $`iconutil -c icns .build/pulse.iconset -o ${icon}`;
  await swift.verifyControls(join(scratch, "controls"));
  const electronVersion = await electron.prepare(join(scratch, "electron"));
  const tauriVersion = await tauri.prepare(join(scratch, "tauri"));
  const verify = await Bun.file(join(import.meta.dir, "verify-web.js")).text();
  for (const subtitle of [before, after]) {
    const check = `if (document.querySelector("#subtitle")?.textContent !== ${JSON.stringify(subtitle)}) throw Error("Wrong subtitle");`;
    await Bun.write(join(scratch, subtitle + ".js"), `(() => { ${check} return ${verify.trim()}; })()`);
  }
  // Development tools and the other variants are never copied into signed apps.
  await symlink(join(root, "node_modules"), join(scratch, "node_modules"));
  return { electron: electronVersion, tauri: tauriVersion, iconBytes: bytes(icon),
    iconSHA256: createHash("sha256").update(await readFile(icon)).digest("hex") };
}

async function inputs(scratch: string, variant: Variant) {
  const work = join(scratch, variant);
  const app = join(work, "Pulse.app");
  const icon = join(scratch, "AppIcon.icns");
  const common = { work, icon, license, app };
  await mkdir(work, { recursive: true });
  await erase(app);
  switch (variant) {
    case "swiftui": {
      const source = join(work, "Reference.swift");
      await erase(join(work, "Pulse"));
      await copyFile(join(import.meta.dir, "../pulse/Reference.swift"), source);
      return { ...common, source, build: () => swift.build({ ...common, source }) };
    }
    case "tauri":
    case "electron": {
      const web = join(work, "web");
      // Discard Cargo's entire target directory. Keep the downloaded sources
      // and the unpacked Electron distribution between clean release builds.
      if (variant === "tauri") await erase(join(work, "project"));
      await cp(join(import.meta.dir, "web"), web, { recursive: true });
      const adapter = variant === "tauri" ? tauri : electron;
      return { ...common, source: join(web, "index.html"), build: () => adapter.build({ ...common, web }) };
    }
    default: {
      const cache = join(work, "hosts");
      await erase(cache);
      const solid = variant.startsWith("solid");
      const demo = solid ? "pulse-solid" : "pulse";
      const dir = join(work, demo);
      await mkdir(join(dir, "src"), { recursive: true });
      await mkdir(join(work, "pulse/src"), { recursive: true });
      for (const file of ["main.ts", "App.tsx"]) {
        await copyFile(join(root, "apps", demo, "src", file), join(dir, "src", file));
      }
      await copyFile(join(root, "apps/pulse/src/model.ts"), join(work, "pulse/src/model.ts"));
      const id = "local.foreign-views.pulse." + variant;
      const build = () => buildApplication({ dir, app, icon, cache, id, name: "Pulse", solid, jsc: variant.endsWith("jsc") });
      return { ...common, source: join(dir, "src/App.tsx"), build };
    }
  }
}

// Keep launching, measuring, archive compression and the source edit outside
// both intervals. The second build starts with only the first build's cache.
async function timed(build: () => Promise<void>) {
  const start = Bun.nanoseconds();
  await build();
  return (Bun.nanoseconds() - start) / 1e6;
}

async function verify(variant: Variant, app: string, scratch: string, subtitle: string) {
  await $`codesign --verify --strict --deep ${app}`.quiet();
  for (const file of ["AppIcon.icns", "LICENSE"]) {
    const original = file === "LICENSE" ? license : join(scratch, file);
    assert((await readFile(join(app, "Contents/Resources", file))).equals(await readFile(original)), file);
  }
  const executable = pulse(app);
  const jsc = variant.endsWith("jsc");
  const bun = variant.endsWith("bun");
  if (jsc || bun) {
    // Compare initial node counts and packet lengths. The parity tests compare content.
    const data = await readFile(jsc ? join(app, "Contents/Resources/Main.js") : executable);
    assert(data.includes(subtitle), variant + " has a stale subtitle");
    const binary = bun ? join(app, "Contents/Frameworks/libForeignViewsNative.dylib") : executable;
    const deps = (await $`otool -L ${binary}`.quiet()).text();
    assert.doesNotMatch(deps, /\/(?:MetalKit|Metal|WebKit)\.framework\//, "Expected a minimal Pulse host");
    let first!: number[];
    await checkWindow([executable], { cwd: scratch }, async ({ commits }) => {
      first = [commits[0].nodes, commits[0].bytes];
    });
    return first;
  }
  if (variant === "swiftui" && subtitle === after) assert((await readFile(executable)).includes(after));
  const env = { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1", FV_VERIFY_WEB: join(scratch, subtitle + ".js") };
  const result = Bun.spawnSync([executable], { env, cwd: scratch, timeout: 90_000, stderr: "pipe" });
  assert(result.success && result.stdout.toString().trim() === "pulse-ok",
    variant + " failed offscreen verification. " + result.stderr.toString().slice(-900));
}

export async function pair(scratch: string, variant: Variant, initial: Map<string, number[]>, qualification: boolean): Promise<Pair> {
  const { app, work, source, build } = await inputs(scratch, variant);
  const original = join(work, "original/Pulse.app");
  await mkdir(join(work, "original"), { recursive: true });
  const cleanMs = await timed(build);
  await rename(app, original);
  await writeFile(source, edit(await readFile(source, "utf8")));
  const rebuildMs = await timed(build);

  for (const [path, subtitle] of [[original, before], [app, after]]) {
    const first = await verify(variant, path, scratch, subtitle);
    if (!first) continue;
    if (!initial.has(subtitle)) initial.set(subtitle, first);
    assert.deepEqual(first, initial.get(subtitle), variant + " reported a different node count or packet length");
  }
  const archive = join(work, "Pulse.zip");
  await $`ditto -c -k --keepParent --norsrc --noextattr ${original} ${archive}`.quiet();
  const row = { variant, cleanMs, rebuildMs, appBytes: measureBytes(original), zipBytes: bytes(archive), editedBytes: measureBytes(app) };
  if (qualification) {
    const unpacked = join(work, "unpacked");
    await $`ditto -x -k --norsrc --noextattr ${archive} ${unpacked}`.quiet();
    const copy = join(unpacked, "Pulse.app");
    await $`codesign --verify --strict --deep ${copy}`.quiet();
    assert.equal(measureBytes(copy), row.appBytes, "Unpacked file sizes changed");
    await erase(unpacked);
  }
  await erase(archive);
  await erase(original);
  await erase(app);
  return row;
}
