import { strict as assert } from "node:assert";
import { cpus } from "node:os";
import { join } from "node:path";
import { initialState, visible, reduceMail, correspondent } from "../apps/mail/src/model";
import { batch, describeColumns, NSTableView, packRows, table } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { buildFixture } from "./native";

const inbox = visible(reduceMail(initialState(), { type: "finishSync" }));
assert.equal(inbox.length, 145);
const columns = [
  { title: "ID", width: 66, mono: true, secondary: true },
  { title: "From", width: 196, bold: true },
  { title: "Subject", width: 366 },
  { title: "Received", width: 112, secondary: true },
];
const rows = inbox.map(m => ({ id: String(m.id), cells: [String(m.id), correspondent(m), m.subject, m.date] }));
const ReactTable = reactView(table), SolidTable = solidView(table);
const out = join(import.meta.dir, "../.build/bench");

// Compare the exact mount bytes. The native run replays that packet through
// the real registry, projection and AppKit root. Scroll never calls Bun.
async function fixture(reuse: boolean) {
  const hits: string[] = [];
  const opts = { reuse, selection: rows[0].id, rowHeight: 29, onSelect: (id: string) => { hits.push(id); } };
  const props = { ...opts, data: packRows(rows, columns.length), revision: 1, columnSpec: describeColumns(columns) };
  const view = new NSTableView({ columns, rows, ...opts });
  const direct = mount(view);
  const hosts = [direct, react(<ReactTable {...props} />), solid(() => SolidTable(props))];
  try {
    for (const host of hosts) {
      assert.equal(host.packets.length, 1);
      assert.deepEqual(host.packets, direct.packets);
      host.send(host.nodes("native")[0], "native", JSON.stringify({ name: "onSelect", value: rows[1].id }), 1);
      assert.deepEqual(host.errors, []);
    }
    assert.deepEqual(hits, Array(3).fill(rows[1].id));
    batch(() => view.set({ query: "Robin Miller" }));
    batch(() => view.set({ query: "" }));
    batch(() => view.replaceRows(rows.toReversed()));
    assert.equal(direct.packets.length, 4);
    const node = direct.nodes("native")[0];
    direct.send(node, "native", JSON.stringify({ name: "onSelect", value: rows[1].id }), 1);
    assert.equal(hits.length, 3, "old revision routed after replacement");
    direct.send(node, "native", JSON.stringify({ name: "onSelect", value: rows.at(-1)!.id }), 2);
    assert.equal(hits.at(-1), rows.at(-1)!.id);
    const prefix = join(out, reuse ? "reuse" : "fresh");
    for (const [i, bytes] of direct.packets.entries()) await Bun.write(prefix + i + ".bin", bytes);
    return { prefix, sizes: direct.packets.map(p => p.length) };
  } finally { for (const h of hosts) h.unmount(); }
}

type Trial = {
  reuse: boolean; requests: number; cells: number; rows: number; visibleCells: number; partialRows: number;
  scrollCallbacks: number; firstLayoutMs: number; footprintMiB: number; afterScrollMiB: number;
  stepsMs: number[]; jumpsMs: number[]; keysMs: number[]; axSelections: number;
};
function run(...cmd: string[]) {
  const result = Bun.spawnSync(cmd, { stderr: "inherit" });
  assert(result.success, cmd[0] + " failed");
  return result.stdout.toString().trim();
}
const bin = await buildFixture("recycling.swift", "recycling");
const pair = [await fixture(false), await fixture(true)];
const runs: Trial[] = [];
const rounds = 5;
for (let i = 0; i < rounds; i++) {
  for (const j of i % 2 === 0 ? [0, 1] : [1, 0]) {
    const trial: Trial = JSON.parse(run(bin, pair[j].prefix));
    assert.equal(trial.reuse, !!j);
    assert.equal(trial.scrollCallbacks, 0);
    assert(trial.visibleCells && trial.partialRows && trial.axSelections);
    assert(j ? trial.cells < trial.requests : trial.cells === trial.requests);
    runs.push(trial);
  }
}
function quantile(samples: number[], p = 0.5) {
  return samples.toSorted((a,b) => a - b)[Math.ceil(samples.length * p) - 1];
}
const summary = [false, true].map(reuse => {
  const group = runs.filter(t => t.reuse === reuse);
  const mid = (f: (v: Trial) => number) => +quantile(group.map(f)).toFixed(3);
  const times = (key: "stepsMs" | "jumpsMs" | "keysMs") =>
    [0.5, 0.95].map(p => mid(t => quantile(key === "keysMs" ? t.keysMs.slice(1) : t[key], p))).join(" / ");
  return { reuse, requests: mid(t => t.requests), cells: mid(t => t.cells), rows: mid(t => t.rows),
    firstLayoutMs: mid(t => t.firstLayoutMs), footprintMiB: mid(t => t.footprintMiB),
    afterScrollMiB: mid(t => t.afterScrollMiB), stepsMs: times("stepsMs"), jumpsMs: times("jumpsMs"),
    firstKeyMs: mid(t => t.keysMs[0]), keysMs: times("keysMs") };
});
const environment = { cpu: cpus()[0].model, arch: process.arch, bun: Bun.version, macOS: run("sw_vers", "-productVersion") };
console.log("Mail ·", rows.length, "rows, identical mount packets in TypeScript, React and Solid.");
console.log("Median of", rounds, "processes per mode. Times through display submission, median / p95 (ms).");
console.table(summary);
await Bun.write(join(out, "recycling.json"), JSON.stringify({
  environment, packets: pair.map(v => v.sizes), records: rows.length, rounds, summary, runs,
}, null, 2) + "\n");
