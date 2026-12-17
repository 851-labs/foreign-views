# Benchmarking Foreign Views on macOS

**Status** · The [desktop comparison](desktop-benchmarks.md) measures signed app size, ZIP size, clean builds and cached rebuilds across seven Pulse implementations. The [live Mail measurements](mail-performance.md) compare hosting the same AppKit control in two hierarchies. The [window benchmarks](window-benchmarks.md) compare handwritten Swift with TypeScript at launch and during Pulse edits.

**How much time and memory does a TypeScript app add over a handwritten SwiftUI app with the same behavior?** Compare SwiftUI, Foreign Views with React, and Foreign Views with Solid on the same Mac. Start with one window, then test an interaction. A timing difference between apps measures the whole implementation. To attribute it to the bridge, measure the bridge separately.

**Desktop use** · The launch, Pulse, Mail and embedded window runners activate apps and require `FOREIGN_VIEWS_VISIBLE_TESTS=1` on the command line. Run them in a dedicated session. The [routine checks](../README.md#verify-without-taking-focus) and the table, paging and editing fixtures stay offscreen.

## First comparison

### 1. How long until the user sees content?

See [the six-window results](window-benchmarks.md#a-measured-run) or [all ten variants](window-benchmarks.md#the-same-source-on-bun-and-javascriptcore) with `--jsc`. Run `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch` to compare handwritten SwiftUI and AppKit, TypeScript targeting each, and React and Solid targeting SwiftUI on this Mac. `--smoke` checks a single launch per mode and app without warmup. Run the full command for timings. The [runner](../benchmarks/launch/run.ts) records the first sample in a final sequence of matching window images as an upper bound on when text settled. It records AppKit’s key-window notification and physical footprint separately with no sampler running. The [probe](../benchmarks/launch/Measure.swift) uses only the benchmark app’s own window and discards every image.

For a separate comparison using continuous recording, use [Legend’s Hello World workload](https://github.com/LegendApp/framework-benchmarks/blob/main/HelloWorld/benchmark/README.md). Build matching release apps with a 1280 × 720 point content area, white background and centered 32-point “Hello, world!” text. Use the stock SwiftUI target and add the two Foreign Views targets. The [runner](https://github.com/LegendApp/framework-benchmarks/blob/main/docs/BENCHMARKS.md) needs an active display, screen recording access for its capture helper, Bun, Xcode tools, FFmpeg and ffprobe.

Record launch to window appearance and launch to readable text separately. Use the first of three consecutive matching video frames for each milestone. A blank window can appear well before the first label. Sample settled physical memory in separate launches with capture off, since recording can alter memory use. Count the runtime and libraries shipped inside each app.

### 2. How quickly does the interface respond?

[Pulse](pulse.md) has a [handwritten SwiftUI reference](../benchmarks/pulse/Reference.swift) with the same four tracks, 16 steps, tempo slider and controls. Run `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse` for CPU and `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --frames` for visual response. Append `--jsc` to both for the [two-runtime comparison](window-benchmarks.md#compare-pulse-on-two-runtimes). The [results](window-benchmarks.md#let-appkit-schedule-the-display) separate the first edit from repeated actions. Keep the [initial pattern and timing](../apps/pulse/src/model.ts), window size, typography, animations and shortcuts aligned across ports.

| Interaction | What it isolates | What to record |
| --- | --- | --- |
| Toggle the first Coral pad while paused | One local edit | Input to first changed frame, affected properties, bytes |
| Shift all four tracks one step | Many changes together | Same metrics as the pad edit, plus main-thread time |
| Play at 120 BPM, then pause | Sustained updates and return to idle | Hitches, missed step changes, CPU while playing and after pause |

Pair each input timestamp with the first frame showing the expected change. A successful [bridge call](../packages/core/src/native.ts) means the Swift model accepted an update. The display can still be showing the old frame. Label a display-link timestamp as an estimate and use captured frames to verify visible changes. Only report packet metrics for implementations that send packets.

## What we can measure today

From the checkout, run each command with inspection and tracing disabled. Save the JSON after each run because subsequent runs overwrite it.

| Command | Scope | Output |
| --- | --- | --- |
| `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse` and `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --frames` | Live Pulse CPU and sampled edits against handwritten SwiftUI | `.build/bench/pulse-cpu.json` and `.build/bench/pulse-frames.json` |
| `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch` | Six matched release windows, activation, glyph verification and process memory | `.build/bench/launch.json` |
| `bun run bench compare` | Pulse event dispatch through React or Solid and binary encoding, with a separate tree parity check | `.build/bench/comparison.json` |
| `bun run bench` | React encoding, separate Swift model updates and Relay list operations | `.build/bench/results.json` |
| `bun run bench edits` | Keyed edits in an AppKit table, Swift application and layout through submission | `.build/bench/edits.json` |
| `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail` | A [real message list](mail-table.md) with AppKit and SwiftUI parents, native key events, worker responses and scroll timing | `.build/bench/mail.json` |
| `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail --frames` | [Window-server samples](mail-performance.md) of the first message, visible selection changes and scrolling | `.build/bench/mail-frames.json` |
| `bun run bench recycling` | [Native cell reuse](recycling.md) during scrolling and keyboard navigation | `.build/bench/recycling.json` |
| `bun run bench static` | [Paired static JSX experiment](static-jsx.md) with the same Pulse inputs | `.build/bench/static.json` |

The following sample comes from [`4c6912f`](https://github.com/851-labs/foreign-views/tree/4c6912ff6add4e4e26b6b4b943882449c187fef6/benchmarks) on an Apple M4 Max with macOS 27.2.1, Bun 1.4.5, React 19.3.1 and Solid 1.9.21. Each cell is the median of five run medians. Each Pulse run used 64 warmups and 256 timed samples per renderer and action.

| Pulse operation | React (µs) | Solid (µs) |
| --- | ---: | ---: |
| Mount | 101.6 | 288.2 |
| Toggle pad | 43.2 | 20.8 |
| Mute or unmute | 37.9 | 21.1 |
| Change tempo | 30.8 | 2.1 |
| Move cursor | 37.9 | 20.2 |
| Shift pattern | 53.3 | 163.1 |

Both renderers sent 76 bytes for the pad edit. Solid took less time for that edit and React took less time for the shift. In the separate 10,000-row fixture, changing one four-byte label produced a 23-byte update. These numbers exclude a live FFI round trip, SwiftUI layout and screen presentation. See [measurement boundaries](performance.md) and [the parity methodology](comparison.md).

## How to compare runs

- Pin source revisions, framework and compiler versions, data fixtures and build flags. Record chip, memory, OS, power mode, display scale, refresh rate and capture cadence. Keep the window visible and alternate the order of apps.
- For startup, discard two warmup rounds and collect ten fresh-process launches per app with warm filesystem caches. Keep any cold-cache trials separate. Report the median and range, retaining every sample.
- For input, report the first action separately. Collect at least 100 subsequent actions per workload and report the median and p95. Treat differences within one capture frame as unresolved. At 60 fps that interval is about 16.7 ms.
- Record correctness failures, missing frames and retries alongside timings. Inspect stalls with [SwiftUI Instruments](https://developer.apple.com/documentation/xcode/understanding-and-improving-swiftui-performance). Use [XCTest hitch metrics](https://developer.apple.com/videos/play/wwdc2025/247/?time=102) to measure time lost to stutters. Keep profiling runs separate from comparison runs.

## Where to expand

| Reference | What to borrow |
| --- | --- |
| [Legend Chat History](https://github.com/LegendApp/framework-benchmarks/blob/main/ChatHistory/benchmark/README.md) | Time first readable conversation, jump to the beginning and switch threads. Use an isolated account with synthetic fixtures because discovery can scan local history. The [published September results](https://github.com/LegendApp/framework-benchmarks#latest-results) used different data. Rerun every target together. |
| [JS Framework Benchmark](https://github.com/krausest/js-framework-benchmark) | Port keyed create, swap, delete, append and every-tenth-row edits. Separate fully mounted and windowed lists. Browser scores use a different rendering pipeline. |
| [Exact’s macOS test harness](https://github.com/expo/exact/blob/main/host/macos/tests/mail/MailLive.swift) | Check viewport coverage alongside frame timings. A fast frame with missing content fails the check. |
| [Nucleus](https://nucleusframework.dev/en/docs/performance/benchmarks/) | Increase the drawing workload in stages. Report CPU kernels, drawing and list loading independently. |

After the three-way comparison, add AppKit as a second native reference. React Native macOS, Electron, Tauri, GPUI and Exact are candidates where equivalent implementations are available. Document differences in features and rendering strategy for each port.

## What to publish

The first useful report pairs a reproducible launch comparison with the Pulse interactions. Include the commands, source revisions, fixture hashes, environment, per-run data and any failed checks. A future dashboard can present five groups side by side.

| Group | Measures |
| --- | --- |
| Startup | Window visible, first readable content, first successful interaction |
| Resources | Settled and peak physical footprint including helpers, idle CPU, bundled MiB |
| Rendering | Input to visible change, frame intervals, hitch time ratio, incorrect frames |
| SDK overhead | Framework work, encoding, packet bytes, FFI and Swift model application with explicit timing boundaries |
| Developer experience | Clean build, incremental build, save to visible hot reload, state retained after the edit |

Measure developer workflows in development builds. Keep release results separate. Establish run-to-run variation before setting regression thresholds.
