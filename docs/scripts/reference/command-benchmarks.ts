import { benchmarks, type BenchmarkName } from "../../../benchmarks/cli";
import type { ApiPage } from "../../src/reference/model";
import { command, mac, type Command } from "./command-entries";

function benchmark(name: BenchmarkName, note: string, options: Pick<Command, "args" | "links" | "details"> = {}) {
  const { summary, source, usage, display } = benchmarks[name];
  return command({
    script: name ? "bench " + name : "bench", summary, source, usage,
    effect: display ? "Dedicated display" : "Offscreen", note, ...options,
  });
}

export function benchmarksPage(): ApiPage {
  return {
    path: "api/cli/benchmarks", group: "Commands", source: "benchmarks/cli.ts", title: "Benchmark commands",
    summary: "Choose a measurement boundary before running a benchmark. Build time, packet cost, native layout and visible response answer different questions.",
    context: ["SDK checkout", "Local reports", "Display opt-in"],
    details: [
      mac + " Run from the checkout root after installing workspace dependencies. Unless noted, the commands below replace their own JSON files in `.build/bench/`.",
      "Use `bun run bench --list` to see all workloads or `bun run bench pulse --help` for one. Use the first two sections on a shared Mac. The final section deliberately activates windows. Smoke runs test the setup. Use complete runs under the same conditions for comparisons.",
    ],
    links: [
      { title: "Performance", id: "benchmark" }, { title: "Logbook", id: "logbook" },
      { title: "Check size limits", id: "api-cli-checks--check-size" },
    ],
    sections: [
      { key: "packages", title: "Signed apps and build time", entries: [
        benchmark("size", "Read sizes.json for logical bytes in signed apps. If a bundle check fails, inspect its signature or initial tree. The comparison uses temporary apps and leaves size baselines unchanged."),
        benchmark("desktop", "The smoke pass writes desktop-smoke.json without rankings. Run the full comparison from a clean checkout for 49 measured build pairs in desktop.json.", {
          args: "--smoke", details: [
            "Use Apple silicon, Rust and Cargo with network access for locked sources. Allow several GiB of temporary space. Provide the pinned Electron 40.10.2 Darwin arm64 ZIP in the standard cache or through `FV_ELECTRON_ZIP`.",
            "A full run checks the revision and tracked inputs before and after measurement. A .partial file is diagnostic only. Check the input revision and archive checksum before retrying.",
          ],
          links: [{ title: "Environment and setup", source: "benchmarks/desktop/README.md" }],
        }),
        {
          key: "desktop-report", name: "bun benchmarks/desktop/report.ts", role: "Offscreen", source: "benchmarks/desktop/report.ts",
          signature: "bun benchmarks/desktop/report.ts [input.json [output-directory]]",
          summary: "Render a completed study into three images, CSV tables, descriptions and draft posts on macOS.",
          details: ["Omit both paths to read `.build/bench/desktop.json` and write to `.build/bench/report`. Incomplete runs and smoke reports fail validation. The renderer writes files locally and publishes nothing."],
          examples: [{ title: "SDK checkout · Offscreen", language: "sh", code: "bun benchmarks/desktop/report.ts benchmarks/desktop/results/m4-max.json",
            note: "Recreates the sample charts using the committed trials without rebuilding seven apps. Existing report files at the destination are replaced." }],
          links: [{ title: "Source trials", source: "benchmarks/desktop/results/m4-max.json" }],
        },
      ] },
      { key: "local", title: "Packets and layout without presentation", entries: [
        benchmark("", "Read results.json alongside the table. The single-string patch check catches packet changes before timing comparisons."),
        benchmark("compare", "Read comparison.json for paired results and environment data. Use the package script so both runtimes run in production mode."),
        benchmark("static", "Read static.json for compiler work and seven rounds of timings. If a tree differs, check the corresponding edit with the static refresh check."),
        benchmark("paging", "Read paging.json for initial bytes, peak memory and bounded page counts. Compare the same row count when estimating a paging benefit."),
        benchmark("edits", "Read edits.json for patch bytes and trial times. If patches exceed the size assertion, check that the edit targets one row by ID."),
        benchmark("recycling", "Read recycling.json for allocations and scroll, jump and key timings. Resolve any mismatched mount packets before comparing reuse."),
      ] },
      { key: "display", title: "Dedicated display only",
        summary: "These commands take focus and may capture their own window. Run only on a dedicated Mac display. The runner refuses without FOREIGN_VIEWS_VISIBLE_TESTS=1 or if FOREIGN_VIEWS_OFFSCREEN=1. Leave other builds and recordings idle.",
        entries: [
          benchmark("launch", "This short pass writes launch-smoke.json. A full run writes launch.json or launch-jsc.json. Investigate any failed image matches before using the timings.",
            { args: "--smoke", links: [{ title: "Window measurements", source: "docs/window-benchmarks.md" }] }),
          benchmark("pulse", "Use `--smoke` to check the setup. Add `--frames` to sample window frames during pad edits, shifts and playback. A full pass writes pulse-cpu.json or pulse-frames.json.",
            { args: "--smoke", links: [{ title: "Pulse methodology", source: "docs/window-benchmarks.md" }] }),
          benchmark("mail", "Use 1–100 rounds, normally six. This pass writes mail.json. Add `--frames` to observe frames and write mail-frames.json. Compare results at the same round count.",
            { args: "--rounds=1", links: [{ title: "Mail measurements", source: "docs/mail-table.md" }] }),
          benchmark("embedded", "Choose 1–100 rounds, normally eight. Add `--settled` for a one-second wait or `--frames` to observe counter color changes. Check the JSON on stdout for matching bridge bytes.",
            { args: "--rounds=1", links: [{ title: "Panel measurements", source: "docs/embedded.md" }] }),
        ],
      },
    ],
  };
}
