import { $ } from "bun";
import { strict as assert } from "node:assert";
import { cpus } from "node:os";
import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { bindings } from "../../tools/cli/modules";
import { writePanel } from "../../tools/cli/embed";
import { sample, stageSwiftHost, type Host, type Trial } from "./fixture";
import { requireDisplay } from "../../tools/check/verification";

requireDisplay("The embedded window benchmark");

const project = import.meta.dir;
const root = resolve(project,"../..");
const rounds = Number(process.argv.find(a => a.startsWith("--rounds="))?.split("=")[1] ?? 8);
const frames = process.argv.includes("--frames");
const settled = process.argv.includes("--settled");
assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 100, "Choose --rounds=1 to 100");
await bindings(project, true, true);
await $`bun run build --project ${project}`.cwd(root).quiet();
await $`swift build --package-path ${project} -c release --product SwiftHost`.quiet();
const output = join(root, ".build/apps");
const bun = join(output, "embedded.app"), swift = join(output, "SwiftHost.app");
const script = join(project, ".build/Counter.js");
const scriptBytes = await writePanel(join(project, "embedded.ts"), script);
const binary = {
  Bun: join(bun, "Contents/MacOS/embedded"),
  Swift: await stageSwiftHost(swift, join(project, ".build/release/SwiftHost"), script,
    join(bun, "Contents/Resources/AppIcon.icns")),
};

async function bytes(path: string): Promise<number> {
  let total = 0;
  for (const file of await readdir(path, { withFileTypes: true })) {
    const item = join(path, file.name);
    if (file.isDirectory()) total += await bytes(item);
    else if (file.isFile()) total += (await stat(item)).size;
    else throw Error("Unexpected bundle entry " + item);
  }
  return total;
}
function median(values: number[]) {
  assert(values.length && values.every(Number.isFinite));
  const sorted = values.toSorted((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
}
function summarize(trials: Trial[], host: Host) {
  const runs = trials.filter(t => t.host === host);
  const mid = (read: (t: Trial) => number) => +median(runs.map(read)).toFixed(3);
  function times(field: "updateMs" | "frameMs") {
    return {
      first: mid(t => t[field][0]),
      nextMedian: mid(t => median(t[field].slice(1))),
      nextP95: mid(t => t[field].slice(1).sort((a,b)=>a-b)[56]),
    };
  }
  return {
    readyMs: mid(t => t.readyMs), memoryMiB: mid(t => t.memoryMiB),
    updateMs: times("updateMs"), frameMs: frames ? times("frameMs") : undefined,
  };
}

const environment = {
  cpu: cpus()[0].model, arch: process.arch, macOS: (await $`sw_vers -productVersion`.quiet()).text().trim(),
  swift: (await $`swift --version`.quiet()).text().split("\n")[0], bun: Bun.version,
};
const packageBytes = { Bun: await bytes(bun), Swift: await bytes(swift) };
const trials: Trial[] = [];
// Prime each binary once, then alternate the first host of every process pair.
for (let round = -1; round < rounds; round++) {
  const order: Host[] = round % 2 ? ["Swift","Bun"] : ["Bun","Swift"];
  for (const host of order) {
    const result = sample(binary[host], host, frames, settled);
    console.error(round < 0 ? "warm-up" : round+1, host, "·", result.readyMs.toFixed(2), "ms to layout");
    if (round >= 0) trials.push(result);
  }
}
assert(trials.every(t => t.bridge.bytes === trials[0].bridge.bytes), "Hosts sent different amounts of data");
const summary = { Bun: summarize(trials,"Bun"), Swift: summarize(trials,"Swift") };
console.log(JSON.stringify({environment, rounds, frames, settleMs: settled ? 1000 : 150, packageBytes, scriptBytes, summary, trials}, null, 2));
