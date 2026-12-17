import { $ } from "bun";
import { dlopen, FFIType } from "bun:ffi";
import { strict as assert } from "node:assert";
import { join, resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { stageBundle } from "../../tools/cli/release/bundle";

const sdk = resolve(import.meta.dir, "../..");
const clock = dlopen("/usr/lib/libSystem.B.dylib", { mach_absolute_time: { args: [], returns: FFIType.u64 } });
const id = "local.foreign-views.panel-comparison";

export async function stageSwiftHost(app: string, executable: string, script: string, icon?: string) {
  await stageBundle(app, id, async target => {
    const contents = join(target, "Contents");
    const resources = join(contents, "Resources");
    await mkdir(join(contents, "MacOS"), { recursive: true });
    await mkdir(resources, { recursive: true });
    await $`ditto --norsrc --noextattr ${executable} ${join(contents, "MacOS/SwiftHost")}`.quiet();
    const plist = (await Bun.file(join(sdk, "Info.plist")).text()).replaceAll("Foreign Views", "SwiftHost")
      .replace("local.foreign-views.demo", id);
    await Bun.write(join(contents, "Info.plist"), plist);
    await Bun.write(join(resources, "LICENSE"), Bun.file(join(sdk,"LICENSE")));
    await Bun.write(join(resources, "Counter.js"), Bun.file(script));
    if (icon) await Bun.write(join(resources, "AppIcon.icns"), Bun.file(icon));
    await $`codesign -fs - --no-strict ${target}`.quiet();
    await $`codesign --verify --deep ${target}`.quiet();
  });
  return join(app, "Contents/MacOS/SwiftHost");
}

export type Host = "Bun" | "Swift";
type Result = {
  ready: number; msPerTick: number; maxHz: number; count: number; width: number; height: number; memoryMiB: number;
  bridge: { commits: number; nodes: number; commands: number; bytes: number; encodeMs: number; nativeMs: number };
  updateMs: number[]; frameMs: number[];
};

export function sample(executable: string, host: Host, observe = false, settled = false) {
  const env: NodeJS.ProcessEnv = { ...process.env, FOREIGN_VIEWS_BENCH_FRAMES: observe ? "1" : "0",
    FOREIGN_VIEWS_BENCH_SETTLED: settled ? "1" : "0" };
  delete env.FOREIGN_VIEWS_TRACE;
  const start = Number(clock.symbols.mach_absolute_time());
  const child = Bun.spawnSync([executable], { env, timeout: 15_000, stderr: "inherit" });
  assert(child.success, host + " process failed or timed out");
  const trial = JSON.parse(child.stdout.toString().trim()) as Result;
  const {ready, msPerTick, ...data} = trial;
  assert(ready > start && msPerTick > 0 && Number.isSafeInteger(ready) && Number.isSafeInteger(start));
  assert.equal(data.count, 61);
  assert.equal(data.bridge.commits, 62);
  assert.equal(data.bridge.nodes, 1);
  assert.equal(data.bridge.commands, 63);
  assert.equal(data.width, 320);
  assert.equal(data.height, 180);
  assert(data.maxHz > 0 && data.memoryMiB > 0);
  assert.equal(data.updateMs.length, 61);
  assert(data.updateMs.every(x => x > 0 && Number.isFinite(x)));
  assert.equal(data.frameMs.length, observe ? 61 : 0);
  assert(data.frameMs.every((x,i) => x >= data.updateMs[i] && Number.isFinite(x)), "Unexpected presentation order");
  return { host, readyMs: (ready-start) * msPerTick, ...data };
}
export type Trial = ReturnType<typeof sample>;
