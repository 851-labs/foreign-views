import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { $ } from "bun";
import { after, before, order, summarize, variants, type Pair, type Variant } from "./study";

export type Report = {
  version: number;
  started: string;
  finished: string;
  git: { commit: string; modified: boolean };
  environment: { iconBytes: number; iconSHA256: string; chip: string; arch: string; macOS: string };
  powerSources: string[];
  fixture: { width: number; height: number; pads: number; before: string; after: string; initialFVPackets: Record<string, number[]> };
  warmup: Pair[];
  rounds: Pair[][];
  summary: ReturnType<typeof summarize>;
};

export function verifyReport(report: Report) {
  assert.equal(report.version, 1);
  assert.equal(report.git.modified, false, "Use a clean checkout");
  assert.match(report.git.commit, /^[a-f0-9]{40}$/);
  assert(Date.parse(report.started) < Date.parse(report.finished), "Invalid study period");
  assert.equal(report.fixture.pads, 64);
  assert.equal(report.fixture.width, 826);
  assert.equal(report.fixture.height, 446);
  assert.equal(report.fixture.before, before);
  assert.equal(report.fixture.after, after);
  assert.equal(report.environment.arch, "arm64");
  assert.match(report.environment.iconSHA256, /^[a-f0-9]{64}$/);
  assert(Number.isSafeInteger(report.environment.iconBytes) && report.environment.iconBytes > 0);
  assert.equal(report.powerSources.length, variants.length + 1);
  assert.deepEqual(report.warmup.map(s => s.variant), order(variants.length - 1));
  const [nodes, bytes] = report.fixture.initialFVPackets[before];
  assert(Number.isSafeInteger(nodes) && nodes > 0 && Number.isSafeInteger(bytes) && bytes > 0);
  assert.deepEqual(report.fixture.initialFVPackets[after], [nodes, bytes + after.length - before.length]);
  for (const sample of [...report.warmup, ...report.rounds.flat()]) {
    for (const size of [sample.appBytes, sample.editedBytes])
      assert(Number.isSafeInteger(size) && size > report.environment.iconBytes);
    assert(Number.isSafeInteger(sample.zipBytes) && sample.zipBytes > 0);
    for (const ms of [sample.cleanMs, sample.rebuildMs]) assert(Number.isFinite(ms) && ms > 0);
  }
  const calculated = summarize(report.rounds);
  assert.deepEqual(report.summary, calculated, "Stored summary differs from the seven measured rounds");
  return calculated.toSorted((a, b) => a.appBytes.median - b.appBytes.median);
}

export function reports(report: Report) {
  const summary = verifyReport(report);
  const trials = ["round,position,variant,app_bytes,zip_bytes,clean_ms,rebuild_ms,edited_app_bytes"];
  for (const [index, round] of report.rounds.entries()) {
    round.forEach((r, i) => trials.push([index + 1, i + 1, r.variant, r.appBytes, r.zipBytes,
      r.cleanMs, r.rebuildMs, r.editedBytes].join(",")));
  }
  const fields = ["appBytes", "zipBytes", "cleanMs", "rebuildMs"] as const;
  const measures = fields.flatMap(field => ["min", "median", "max"].map(key => field + "_" + key));
  const table = ["variant,label,n," + measures.join(",")];
  for (const row of summary) {
    const values = fields.flatMap(field => [row[field].min, row[field].median, row[field].max]);
    table.push([row.variant, row.label, row.n, ...values].join(","));
  }
  const mib = (n: number) => (n / 2 ** 20).toFixed(2);
  const seconds = (n: number) => (n / 1e3).toFixed(2);
  const sizes = summary.map(row =>
    `${row.label} ${mib(row.appBytes.median)} MiB signed, ${mib(row.zipBytes.median)} MiB zipped.`);
  const times = summary.toSorted((a, b) => a.cleanMs.median - b.cleanMs.median).map(row =>
    `${row.label} ${seconds(row.cleanMs.median)} s clean, ${seconds(row.rebuildMs.median)} s after one edit.`);
  const { chip, macOS, iconBytes } = report.environment;
  const intro = `Pulse, a 64-pad sequencer. Medians of 7 builds on ${chip}, macOS ${macOS}, arm64. `;
  const jsc = "JSC means system JavaScriptCore.";
  const sizeAlt = intro + sizes.join(" ") + ` Same ${mib(iconBytes)} MiB icon in all apps. ${jsc}`;
  const portraitAlt = "The Foreign Views window shows four rows of pads, 24 lit, paused at 108 BPM. " + sizeAlt;
  const timeAlt = intro + times.join(" ") + ` Dependencies prepared. Electron starts prebuilt. The edit reuses cached build products. ${jsc}`;
  const byID = (key: Variant) => summary.find(row => row.variant === key)!;
  const swift = byID("swiftui"), solid = byID("solid-jsc"), react = byID("react-jsc");
  const url = "https://github.com/851-labs/foreign-views/blob/main/docs/desktop-benchmarks.md";
  const difference = solid.zipBytes.median - swift.zipBytes.median;
  const first = `I built the same 64-pad Mac sequencer seven ways.

Median signed size, 7 runs on ${chip}
SwiftUI — ${mib(swift.appBytes.median)} MiB
Foreign Views (Solid + JSC) — ${mib(solid.appBytes.median)} MiB
Foreign Views (React + JSC) — ${mib(react.appBytes.median)} MiB

Zipped, Solid + JSC was ${mib(Math.abs(difference))} MiB ${difference >= 0 ? "larger" : "smaller"} than SwiftUI.

${url}`;
  const second = `Electron starts with prebuilt Chromium. Tauri compiles Rust dependencies. Foreign Views builds a Swift host once and reuses it.

Solid + JavaScriptCore took ${seconds(solid.cleanMs.median)} s clean and ${seconds(solid.rebuildMs.median)} s to rebuild and sign after a subtitle edit.

Medians of 7 runs on ${chip}.`;
  const readme = `Pulse for macOS
${url}

In this folder
• pulse-sizes.png and pulse-builds.png show the same 64-pad sequencer in seven configurations.
• pulse-portrait.png combines the Foreign Views screenshot with the same size figures for a phone.
• Use pulse-portrait.png or pulse-sizes.png for the first draft in pulse-posts.txt. Use pulse-builds.png for the second. Each image has its own description in pulse-alt-text.txt.
• pulse-summary.csv gives the minimum, median and maximum of seven runs per configuration.
• pulse-trials.csv lists 49 pairs in measured order. Each pair is a clean build and one cached rebuild.
• pulse-results.json adds the seven excluded warmup pairs, versions, fixture, environment and revision.

Every app includes the same ${mib(iconBytes)} MiB icon and is signed ad hoc. Sizes count regular files in the original app and a ZIP of that app. Times include signing with prepared dependencies. Build pipelines do different work. These measurements cannot tell us how quickly an app starts, responds to clicks or refreshes during development.

Measured on ${chip} running macOS ${macOS}. All sizes in the data files are bytes. All durations are milliseconds. One MiB is 1,048,576 bytes.

Measured sources
https://github.com/851-labs/foreign-views/tree/${report.git.commit}/benchmarks/desktop
`;
  return {
    "README.txt": readme,
    "pulse-results.json": JSON.stringify(report, null, 2) + "\n",
    "pulse-trials.csv": trials.join("\n") + "\n",
    "pulse-summary.csv": table.join("\n") + "\n",
    "pulse-posts.txt": [first, second].join("\n\n---\n\n") + "\n",
    "pulse-alt-text.txt": `pulse-sizes.png\n\n${sizeAlt}\n\npulse-builds.png\n\n${timeAlt}\n\npulse-portrait.png\n\n${portraitAlt}\n`,
  };
}

if (import.meta.main) {
  const [input = ".build/bench/desktop.json", output = ".build/bench/report"] = process.argv.slice(2);
  const raw = await Bun.file(input).json();
  const files = reports(raw);
  await mkdir(output, { recursive: true });
  const logo = resolve(import.meta.dir, "../../docs/media/fold-rounded-256.png");
  const pulse = resolve(import.meta.dir, "../../docs/media/pulse-window.jpg");
  await $`swift ${join(import.meta.dir, "Cards.swift")} ${input} ${output} ${logo} ${pulse}`;
  for (const [filename, content] of Object.entries(files)) await Bun.write(join(output, filename), content);
  console.log("Wrote three charts, their alt text, post drafts, and both CSV files to", output);
}
