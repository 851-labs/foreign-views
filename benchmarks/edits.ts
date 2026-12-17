import { strict as assert } from "node:assert";
import { cpus } from "node:os";
import { batch, NSTableView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { sample } from "../apps/logbook/src/model";
import { buildFixture } from "./native";

const binary = await buildFixture("edits.swift", "edits");
const columns = ["Time", "Level", "Source", "Message"].map((title, i) => ({ title, width: i === 3 ? 290 : 132 }));
const warmup = 16, edits = 128;
const stats = (samples: number[]) => {
  const sorted = samples.toSorted((a,b) => a - b);
  return [0.5,0.95].map(p => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(3)).join(" / ");
};
const runs = [];
for (const count of [100, 10_000, 100_000]) {
  const { rows } = sample(count);
  const table = new NSTableView({ rows, columns, selection: "6" });
  const host = mount(table);
  const jsMs: number[] = [];
  const path = ".build/bench/edits-" + count;
  try {
    for (let i = 0; i < warmup + edits; i++) {
      const target = rows[5], cells = [...target.cells];
      cells[3] = "Revised " + i;
      const start = performance.now();
      batch(() => table.updateRows([{ id: target.id, cells }]));
      jsMs.push(performance.now() - start);
    }
    const [first, ...patches] = host.packets;
    assert.deepEqual(host.errors, []);
    assert.equal(patches.length, warmup + edits);
    const bytes = patches.map(p => p.length);
    assert(Math.max(...bytes) < 512);
    await Bun.write(path + ".mount", first);
    const file = new Blob(patches.flatMap(p => [new Uint32Array([p.length]), p]));
    await Bun.write(path + ".bin", file);
    const cmd = Bun.spawnSync([binary, path, String(count)], { stderr: "inherit" });
    assert(cmd.success);
    const swift: { mountMs: number; applyMs: number[]; layoutMs: number[] } = JSON.parse(cmd.stdout.toString());
    assert.equal(swift.applyMs.length, edits + warmup);
    runs.push({ count, mountBytes: first.length, bytes, jsMs, ...swift });
  } finally { host.unmount(); }
}
console.log("Visible Logbook row · time in ms (median / p95) · stages measured separately");
console.table(runs.map(t => ({
  rows: t.count, mountBytes: t.mountBytes, editBytes: Math.max(...t.bytes),
  js: stats(t.jsMs.slice(warmup)), apply: stats(t.applyMs.slice(warmup)), layout: stats(t.layoutMs.slice(warmup)),
})));
const environment = { cpu: cpus()[0].model, arch: process.arch, bun: Bun.version };
await Bun.write(".build/bench/edits.json", JSON.stringify({ environment, edits, warmup, runs }, null, 2) + "\n");
