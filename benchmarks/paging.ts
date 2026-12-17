import { strict as assert } from "node:assert";
import { cpus } from "node:os";
import { NSTableView, PagedRows, PagedTableView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { sample, sampleRow } from "../apps/logbook/src/model";
import { buildFixture } from "./native";

const binary = await buildFixture("paging.swift", "paging");
const columns = ["Time", "Level", "Source", "Message"].map((title,i) => ({ title, width: i === 3 ? 290 : 132 }));
type Trial = {
  total: number; mode: string; mountBytes: number; firstBytes: number; totalBytes: number; pages: number;
  maxPages: number; maxRows: number; maxBytes: number; visible: number; peakMiB: number; firstApplyMs: number;
};

async function run(total: number, mode: "paged" | "snapshot"): Promise<Trial> {
  const table = mode === "snapshot" ? new NSTableView({ columns, rows: sample(total).rows })
    : new PagedTableView(new PagedRows({ columns, total, read: ({ start, count }) =>
      Array.from({ length: count }, (_, i) => sampleRow(start + i)) }));
  const host = mount(table);
  const child = Bun.spawn([binary, String(total), mode], {
    stdin: "pipe", stdout: "pipe", stderr: "inherit", timeout: 30_000,
  });
  const submit = async (data: Uint8Array) => {
    child.stdin.write(new Uint32Array([data.byteLength]));
    child.stdin.write(data);
    await child.stdin.flush();
  };
  try {
    await submit(host.packets[0]);
    let text = "", report: Trial | undefined;
    for await (const chunk of child.stdout) {
      const lines = (text + Buffer.from(chunk).toString("utf8")).split("\n");
      text = lines.pop()!;
      for (const line of lines) {
        if (line.startsWith("{")) { report = JSON.parse(line); continue; }
        assert.match(line, /^page [0-9]+$/);
        const value = Number(line.slice(5)), before = host.packets.length;
        host.send(host.nodes("native")[0], "native", JSON.stringify({ name: "onRequest", value }), 1);
        await Promise.resolve();
        host.tree.flush();
        assert.deepEqual(host.errors, []);
        assert.equal(host.packets.length, before + 1);
        await submit(host.packets[before]);
      }
    }
    assert.equal(await child.exited, 0);
    assert(report && report.visible > 100 && report.peakMiB > 0);
    assert.equal(report.totalBytes, host.packets.reduce((s, p) => s+p.length,0));
    if (mode === "paged") {
      assert(report.firstBytes < 45_000);
      assert(report.maxPages <= 4 && report.maxRows <= 1024);
      assert(report.pages > 3 && report.pages < 32);
    } else assert.equal(report.firstBytes, report.totalBytes);
    return { ...report, total, mode, mountBytes: host.packets[0].length };
  } finally {
    if (child.exitCode == null) child.kill();
    await child.exited;
    host.unmount();
  }
}

const runs: Trial[] = [];
const cases = [[100_000, "snapshot"], [100_000, "paged"], [1_000_000, "paged"]] as const;
// Rotate the first trial. Each row starts in a fresh native process.
for (let i=0; i<6; i++) {
  for (let j=0; j<cases.length; j++) {
    const [count, mode] = cases[(i+j) % cases.length];
    runs.push(await run(count, mode));
  }
}
console.table(cases.map(([count, mode]) => {
  const group = runs.filter(r => r.total === count && r.mode === mode);
  function median(get: (r: Trial) => number) {
    const values = group.map(get).sort((a,b) => a-b);
    return +((values[2]+values[3]) / 2).toFixed(2);
  }
  return { count, mode, bytes: median(r=>r.firstBytes), applyMs: median(r=>r.firstApplyMs),
    nativeMiB: median(r=>r.peakMiB), allBytes: median(r=>r.totalBytes), maxRowsCached: Math.max(...group.map(r=>r.maxRows)) };
}));
await Bun.write(".build/bench/paging.json", JSON.stringify({
  cpu: cpus()[0].model, arch: process.arch, bun: Bun.version, runs,
}, null, 2) + "\n");
