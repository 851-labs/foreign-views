import type { ApiEntry, ApiPage } from "../../src/reference/model";
import { command, mac } from "./command-entries";

function local(script: string, source: string, summary: string, note: string) {
  return command({ script, source: "benchmarks/" + source, summary, note, effect: "Offscreen" });
}

function display(script: string, usage: string, args: string, summary: string, note: string): ApiEntry {
  const suite = script.split(":")[1];
  return command({
    script, source: "benchmarks/" + suite + "/run.ts", summary, note, usage, args, effect: "Dedicated display",
    links: [{ title: "Measurement method", source: "docs/" + (suite === "embedded" ? "embedded" : suite === "mail" ? "mail-table" : "window-benchmarks") + ".md" }],
  });
}

export function benchmarksPage(): ApiPage {
  return {
    path: "api/cli/benchmarks", group: "Commands", source: "package.json", title: "Benchmark commands",
    summary: "Choose a measurement boundary before running a benchmark. Build time, packet cost, native layout and visible response answer different questions.",
    context: ["SDK checkout", "Local reports", "Display opt-in"],
    details: [
      mac + " Run from the checkout root after installing workspace dependencies. Unless noted, the commands below replace their own JSON files in `.build/bench/`.",
      "Use the first two sections on a shared Mac. The final section deliberately activates windows. Smoke runs test the setup. Use complete runs under the same conditions for comparisons.",
    ],
    links: [{ title: "Read the results", id: "performance" }, { title: "Check size limits", id: "api-cli-checks--check-size-all" }],
    sections: [
      { key: "packages", title: "Signed apps and build time", entries: [
        local("bench:size", "bundle-size/run.ts", "Compare one label and Mail across Bun, JavaScriptCore and handwritten Swift. Also build the label with all native features.",
          "Read sizes.json for logical bytes in signed apps. If a bundle check fails, inspect its signature or initial tree. The comparison uses temporary apps and leaves size baselines unchanged."),
        command({
          script: "bench:desktop", source: "benchmarks/desktop/run.ts", usage: "[--smoke]", args: "--smoke", effect: "Offscreen",
          summary: "Build, sign and exercise seven Pulse variants, including SwiftUI, four Foreign Views configurations, Tauri and Electron.",
          note: "The smoke pass writes desktop-smoke.json without rankings. Run the full comparison from a clean checkout for 49 measured build pairs in desktop.json.",
          details: [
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
        local("bench", "run.tsx", "Measure React mount and patch encoding, Swift model updates and a headless Relay workload.",
          "Read results.json alongside the table. The single-string patch check catches packet changes before timing comparisons."),
        local("bench:compare", "compare.ts", "Replay the same Pulse actions in production React and Solid through packet encoding.",
          "Read comparison.json for paired results and environment data. Use the package script so both runtimes run in production mode."),
        local("bench:static", "static/run.ts", "Compare Pulse with and without experimental static templates and verify view identity after edits.",
          "Read static.json for compiler work and seven rounds of timings. If a tree differs, check the corresponding edit with the static refresh check."),
        local("bench:paging", "paging.ts", "Compare Logbook snapshots and paged reads in fresh native processes up to one million rows.",
          "Read paging.json for initial bytes, peak memory and bounded page counts. Compare the same row count when estimating a paging benefit."),
        local("bench:edits", "edits.ts", "Edit one Logbook row across three table sizes. Measure JavaScript, native apply and layout separately.",
          "Read edits.json for patch bytes and trial times. If patches exceed the size assertion, check that the edit targets one row by ID."),
        local("bench:recycling", "recycling.tsx", "Replay equivalent Mail table packets with and without reusable AppKit views.",
          "Read recycling.json for allocations and scroll, jump and key timings. Resolve any mismatched mount packets before comparing reuse."),
      ] },
      { key: "display", title: "Dedicated display only",
        summary: "These commands take focus and may capture their own window. Run only on a dedicated Mac display. The runner refuses without FOREIGN_VIEWS_VISIBLE_TESTS=1 or if FOREIGN_VIEWS_OFFSCREEN=1. Leave other builds and recordings idle.",
        entries: [
          display("bench:launch", "[--jsc] [--smoke]", "--smoke",
            "Launch sample label windows and compare first matching text, memory and idle CPU. Add JavaScriptCore variants with the JSC option.",
            "This short pass writes launch-smoke.json. A full run writes launch.json or launch-jsc.json. Investigate any failed image matches before using the timings."),
          display("bench:pulse", "[--jsc] [--smoke] [--frames]", "--smoke",
            "Drive the Pulse sequencer and record resource use and packet counts. Include JavaScriptCore windows with the JSC option.",
            "The example writes pulse-cpu-smoke.json. A complete CPU pass writes pulse-cpu.json or pulse-jsc-cpu.json. Use the separate frames pass to inspect motion."),
          display("bench:pulse:frames", "[--jsc] [--smoke]", "--smoke",
            "Sample Pulse window frames while the driver edits pads, shifts the grid and starts playback.",
            "This shortcut supplies the frames option. Check pulse-frames-smoke.json for a valid short pass. Full reports use pulse-frames.json or pulse-jsc-frames.json."),
          display("bench:mail", "[--rounds=N] [--frames]", "--rounds=1",
            "Compare Mail’s AppKit and SwiftUI lists through display submission in matched windows.",
            "Writes mail.json. Choose 1–100 rounds, normally six. A single round is useful for checking that the viewport sizes agree."),
          display("bench:mail:frames", "[--rounds=N]", "--rounds=1",
            "Run the Mail comparison with window-frame observation enabled.",
            "Writes mail-frames.json. Use the same 1–100 round count as the submission pass and inspect rejected samples before comparing lists."),
          display("bench:embedded", "[--rounds=N] [--settled] [--frames]", "--rounds=1",
            "Compare a Bun counter window to the same interaction in a Swift-owned panel.",
            "JSON goes to stdout. Use 1–100 rounds, normally eight. The settled option increases the wait from 150 ms to one second. A mismatch in bridge bytes invalidates the comparison."),
          display("bench:embedded:frames", "[--rounds=N] [--settled]", "--rounds=1",
            "Observe counter color changes in captured frames of the Bun and Swift-hosted windows.",
            "JSON goes to stdout. Choose 1–100 rounds and keep the settling delay consistent with the uncaptured run. Check for complete color changes before interpreting the result."),
        ],
      },
    ],
  };
}
