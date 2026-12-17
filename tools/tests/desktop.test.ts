import { reports, verifyReport, type Report } from "../../benchmarks/desktop/report";
import { expect, test } from "bun:test";
import { after, before, edit, order, stats, summarize, variants } from "../../benchmarks/desktop/study";

test("Pulse rotates build order and rejects unbalanced results", () => {
  const rounds = variants.map((_, i) => order(i).map(variant => ({
    variant, cleanMs: i + 1, rebuildMs: i + 2, appBytes: 500, editedBytes: 503, zipBytes: 160,
  })));
  for (const name of variants) {
    const positions = rounds.map(rows => rows.findIndex(row => row.variant === name));
    expect(new Set(positions).size).toBe(variants.length);
  }
  const table = summarize(rounds);
  for (const row of table) expect(row.cleanMs).toEqual({ min: 1, median: 4, max: 7 });
  expect(() => summarize(rounds.slice(1))).toThrow();
  rounds[2][1].variant = rounds[2][0].variant;
  expect(() => summarize(rounds)).toThrow();
});

test("the desktop study rejects stale edits and invalid observations", async () => {
  for (const path of ["apps/pulse/src/App.tsx", "apps/pulse-solid/src/App.tsx", "benchmarks/pulse/Reference.swift", "benchmarks/desktop/web/index.html"]) {
    const original = await Bun.file(path).text();
    expect(edit(original).replace(after, before)).toBe(original);
  }
  for (const source of [after, before + before]) expect(() => edit(source)).toThrow();
  expect(stats([10, 3, 4, 8]).median).toBe(6);
  for (const invalid of [[], [0], [NaN], [-1], [Infinity]]) expect(() => stats(invalid)).toThrow();
});

const sample = () => Bun.file(new URL("../../benchmarks/desktop/results/m4-max.json", import.meta.url)).json() as Promise<Report>;

test("the recorded Pulse study reproduces its medians, CSV trials and post drafts", async () => {
  const raw = await sample();
  const files = reports(raw);
  expect(JSON.parse(files["pulse-results.json"])).toEqual(raw);
  const csv = files["pulse-trials.csv"].trim().split("\n").slice(1);
  expect(csv.length).toBe(49);
  for (const [index, row] of raw.rounds.flat().entries()) {
    const columns = csv[index].split(",");
    expect(columns[2]).toBe(row.variant);
    expect(columns.slice(3).map(Number)).toEqual([row.appBytes, row.zipBytes, row.cleanMs, row.rebuildMs, row.editedBytes]);
  }
  expect(files["pulse-summary.csv"].trim().split("\n").length).toBe(8);
  const drafts = files["pulse-posts.txt"].trim().split("\n\n---\n\n");
  expect(drafts.length).toBe(2);
  for (const draft of drafts) expect(draft.replace(/https:\/\/\S+/g, "x".repeat(23)).length).toBeLessThanOrEqual(280);
  for (const row of raw.summary) expect(files["pulse-alt-text.txt"]).toContain(row.label);
});

test("charts reject incomplete, inconsistent or uncommitted measurements", async () => {
  const raw = await sample();
  for (const change of [
    (r: Report) => r.rounds.pop(),
    (r: Report) => r.warmup.pop(),
    (r: Report) => r.rounds[1].reverse(),
    (r: Report) => r.summary[0].appBytes.median++,
    (r: Report) => r.rounds[0][0].cleanMs = -1,
    (r: Report) => r.git.modified = true,
    (r: Report) => r.fixture.initialFVPackets[after][1]++,
    (r: Report) => r.fixture.width = 0,
  ]) {
    const copy = structuredClone(raw);
    change(copy);
    expect(() => verifyReport(copy)).toThrow();
  }
});
