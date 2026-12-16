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
  for (const path of ["apps/pulse/App.tsx", "apps/pulse-solid/App.tsx", "benchmarks/pulse/Reference.swift", "benchmarks/desktop/web/index.html"]) {
    const original = await Bun.file(path).text();
    expect(edit(original).replace(after, before)).toBe(original);
  }
  for (const source of [after, before + before]) expect(() => edit(source)).toThrow();
  expect(stats([10, 3, 4, 8]).median).toBe(6);
  for (const invalid of [[], [0], [NaN], [-1], [Infinity]]) expect(() => stats(invalid)).toThrow();
});
