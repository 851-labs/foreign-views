# One Mac sequencer, seven release builds

We built Pulse with SwiftUI, four Foreign Views configurations, Tauri and Electron. For this app, **Foreign Views with Solid and system JavaScriptCore added 0.79 MiB to the signed app and 0.26 MiB to the ZIP** over handwritten SwiftUI. The SwiftUI build was the smallest. Electron was the quickest to package from prepared dependencies.

[Measured revision `1aabf70`](https://github.com/851-labs/foreign-views/tree/1aabf70ae75c482cdc0fae54b662ae86fc4b00a3/benchmarks/desktop) · [49 paired trials and warmup](../benchmarks/desktop/results/m4-max.json) · [Reproduce on a Mac](../benchmarks/desktop/README.md)

## Release size

Each number is the median of seven rounds on one Apple M4 Max. All bundles contain the same 1.31 MiB Pulse icon and license. One MiB is 1,048,576 bytes.

| Implementation | Signed .app | ZIP |
| --- | ---: | ---: |
| SwiftUI | 1.75 MiB | 1.39 MiB |
| Foreign Views · Solid + JSC | 2.54 MiB | 1.65 MiB |
| Foreign Views · React + JSC | 2.65 MiB | 1.68 MiB |
| Tauri | 7.39 MiB | 3.43 MiB |
| Foreign Views · Solid + Bun | 86.90 MiB | 39.57 MiB |
| Foreign Views · React + Bun | 87.00 MiB | 39.60 MiB |
| Electron | 273.92 MiB | 108.74 MiB |

The JavaScriptCore (JSC) variants run TypeScript compiled to JavaScript using the engine built into macOS. Both JSC and Bun versions render native views. The Bun variants ship their runtime and provide Bun APIs. Tauri uses the system WebKit engine. Electron bundles Chromium, Node, helpers and locales.

Signed size sums regular file lengths in the original arm64 app, including resources and ad hoc signatures. System frameworks and symlinks contribute zero. ZIP uses the same `ditto` command for each original app. The figures exclude installers and notarization.

## Time to build and sign

The edit changes the subtitle from “Light sequencer” to “Step sequencer v2”. The second build creates a new signed app with the first build’s cache. Each range shows the minimum and maximum across the seven paired trials.

| Implementation | Clean median | Clean range | Edited median | Edited range |
| --- | ---: | ---: | ---: | ---: |
| Electron | 1.15 s | 1.10–1.49 s | 1.14 s | 1.09–1.49 s |
| SwiftUI | 1.79 s | 1.67–2.02 s | 1.62 s | 1.48–1.78 s |
| Foreign Views · Solid + Bun | 10.81 s | 10.07–11.23 s | 1.12 s | 1.03–1.41 s |
| Foreign Views · React + Bun | 10.89 s | 10.14–11.05 s | 1.07 s | 1.06–1.18 s |
| Foreign Views · React + JSC | 12.11 s | 11.22–12.38 s | 0.87 s | 0.82–1.14 s |
| Foreign Views · Solid + JSC | 12.31 s | 11.18–12.73 s | 0.99 s | 0.79–1.19 s |
| Tauri | 25.71 s | 24.24–27.63 s | 6.37 s | 6.22–7.78 s |

Foreign Views + Solid with JSC took **12.31 s** to build from clean outputs. Reusing the Swift host brought the second signed build to **0.99 s**. The direct SwiftUI build recompiles both sources. Tauri compiles locked Rust dependencies on a clean build. Electron copies and signs a prebuilt distribution. These differences matter when choosing a build pipeline.

We timed packaging with downloads and the common icon ready. The clock includes each adapter’s compilation or copying, bundling, signing and signature check. Each app also passes the same strict verification outside the timing. Editing the file, compressing the archive and launching the app are outside both intervals. Hot reload, launch latency, rendering speed, memory and energy require separate measurements.

## What the apps do

![The Foreign Views version of Pulse, with four rows of colored pads, mute buttons, playback controls and a tempo slider](media/pulse-window.jpg)

All seven builds start paused at 108 BPM, with 24 of 64 pads lit in an 826 × 446 pt window. You can switch pads, mute tracks, play, change tempo, shift the pattern, clear it and reset. Pulse is a visual sequencer. It produces no audio. Tauri and Electron share [one web implementation](../benchmarks/desktop/web). The [SwiftUI reference](../benchmarks/pulse/Reference.swift), [React app](../apps/pulse/src/App.tsx) and [Solid app](../apps/pulse-solid/src/App.tsx) use native controls.

The [offscreen checks](../benchmarks/desktop/README.md#correctness-checks) exercise key behavior and verify original and edited packages. Every Foreign Views launch reported 234 initial nodes, with 14,001 bytes before the edit and 14,003 bytes after. The [renderer tests](../apps/pulse/tests/parity.test.ts) check actual content separately.

## Test conditions

- One 14-core Apple M4 Max with 36 GiB of memory on AC power. macOS 27.2.1, arm64, macOS SDK 27.3, Swift 6.4.4 and Rust 1.100.1.
- Bun 1.4.5, React 19.3.1, Solid 1.9.21, Electron 40.10.2 and Tauri 2.13.1. The raw report includes exact toolchain strings and the icon checksum.
- One excluded qualification pass, then seven sequential rounds. The starting variant rotates so each variant occupies each position once. Predecessors are largely fixed. The Mac was shared, and system and compiler caches could stay warm. Small differences in timing may be noise.
- These are single-machine results for this implementation. See [launch and Pulse input measurements](window-benchmarks.md) for separate display tests and [label and Mail releases](standalone.md#measured-size) for the impact of native feature selection.

## Rebuild the report

Follow the [setup instructions](../benchmarks/desktop/README.md#reproduce) to measure your own Mac, or regenerate the charts directly from this sample on macOS with Bun and Swift installed.

```sh
bun benchmarks/desktop/report.ts benchmarks/desktop/results/m4-max.json
```

The [report generator](../benchmarks/desktop/report.ts) checks the order, sample count and summaries before writing two landscape tables, a portrait chart with the Pulse window, alt text, raw data, CSVs and post drafts to `.build/bench/report/`.
