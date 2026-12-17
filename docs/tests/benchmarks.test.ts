import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { content } from "../scripts/content";
import { ranked } from "../src/search";
import { benchmarks } from "../../benchmarks/cli";
import { summary } from "../../benchmarks/desktop/results/m4-max.json";

test("search and both release tables use the checked-in Pulse trial results", async () => {
  const { html, search, anchors } = await content();
  expect(anchors["desktop-releases"]).toBe("performance");
  for (const query of ["Tauri", "Electron", "bench desktop"]) {
    expect(ranked(search, query)[0]?.id).toBe("desktop-releases");
  }
  const $ = load(html);
  const tables = $("#desktop-releases").nextUntil("h2").find("table");
  expect(tables.length).toBe(2);
  for (const [i, field] of (["appBytes", "cleanMs"] as const).entries()) {
    const rows = tables.eq(i).find("tbody tr");
    expect(rows.length).toBe(7);
    const ordered = summary.toSorted((a, b) => a[field].median - b[field].median);
    rows.each((index, tr) => {
      const cells = $(tr).find("td");
      const row = ordered[index];
      expect(cells.eq(0).text()).toBe(row.label);
      const pair = i === 0 ? [row.appBytes, row.zipBytes] : [row.cleanMs, row.rebuildMs];
      for (const [j, { median }] of pair.entries()) {
        expect(cells.eq(j + 1).text()).toBe(i === 0
          ? (median / 2 ** 20).toFixed(2) + " MiB"
          : (median / 1000).toFixed(2) + " s");
      }
    });
  }
});

test("snippets that activate benchmark windows include the explicit display opt-in", async () => {
  const { snippets } = await content();
  const visible = Object.entries(benchmarks).filter(([, suite]) => suite.display).map(([name]) => name);
  const commands = snippets.flatMap(s => s.text.split("\n")).filter(line =>
    visible.includes(/\bbun run bench (\S+)/.exec(line)?.[1] ?? ""));
  expect(commands.length).toBeGreaterThan(0);
  for (const line of commands) expect(line).toMatch(/^FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run /);
});
