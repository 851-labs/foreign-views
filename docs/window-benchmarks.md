# Comparing a TypeScript window with Swift

This comparison answers two questions about a small Mac app. How long does it take to open the same window, and how much memory does it keep? The next workload uses Pulse to measure interaction costs.

## A single label

Run `bun run bench:launch` from the checkout in a logged-in Mac session. Allow about five minutes. The command brings many short-lived windows to the front, so leave the Mac on an active display. Keep other builds and captures off during the run. Use `bun run bench:launch --smoke` for one process per variant and mode. That checks correctness without producing comparable timings.

The [runner](../benchmarks/launch/run.ts) builds six local release apps in a temporary directory. They share a hidden title bar, a menu, an icon, a white 1280 × 720 point content area and the same 32-point black “Hello, world!” label.

| Variant | Application code | Label |
| --- | --- | --- |
| AppKit | [Swift](../benchmarks/launch/Reference.swift) | NSTextField centered with constraints |
| TSAppKit | [TypeScript](../benchmarks/launch/appkit.ts) | NSTextField in two NSStackViews |
| SwiftUI | [Swift](../benchmarks/launch/Reference.swift) | Text in an NSHostingView |
| TSSwiftUI | [TypeScript](../benchmarks/launch/swiftui.ts) | SwiftUI Text, imperative API |
| React | [TSX](../benchmarks/launch/react.tsx) | SwiftUI Text, React reconciler |
| Solid | [TSX](../benchmarks/launch/solid.tsx) | SwiftUI Text, Solid universal renderer |

The two Swift references link directly to the system frameworks. The four Foreign Views apps use the production Bun executable and the release Swift host. A [measurement library](../benchmarks/windows/WindowProbe.swift) ships in all six benchmark bundles and loads before the app opens its window. It is absent from normal builds.

### What the clock measures

Each pass discards two warmup rounds, then rotates the six programs through all launch positions twice. Each launch gets a fresh process with warm filesystem caches. The parent reads the same Mach clock as the child just before spawning the packaged executable. This excludes Finder and Launch Services. Results include process setup, framework initialization, the app’s own code and the measurement library.

- **Key window** ends when AppKit announces that the window became key. A user could still be looking at a blank window.
- **Verified text** ends at the return of the first of three consecutive matching image requests. The [probe](../benchmarks/launch/Measure.swift) requests only this app’s window, checks white background samples, finds the centered text and compares the dimensions, position, ink count and dark-pixel mask hash with the SwiftUI reference. It records the start and end of every request and discards the images. This is an upper bound that includes capture startup and image delivery. It cannot establish the first physical display frame.
- **Memory** comes from `phys_footprint` of the launched process after 1.25 seconds. **Idle CPU** measures user plus system CPU time over the next second as a percentage of one logical core. Both use the same uncaptured processes as the key-window numbers. System services and the window server are outside the measurement.
- **Size** sums regular files in the complete signed bundle, including the shared probe, runtime, frameworks, license and resources. This is an uncompressed on-disk file total. It does not predict RAM use.

The [build recipe](../benchmarks/windows/build.ts) pins the deployment target, compiles Swift with optimization, uses production JavaScript, verifies each signature and records fixture hashes and versions. Inspection and commit tracing stay off. `.build/bench/launch.json` contains individual observations including warmups, environment details, summaries and a success flag. A smoke run writes a separate `launch-smoke.json`. Preserve the JSON before rerunning.

These measurements cover the complete implementations, including different layout and runtime choices. Use the [packet benchmarks](performance.md) for costs inside the SDK. The [benchmark plan](benchmark-plan.md) also describes a continuous-recording comparison. Its timing boundaries are different.

### A measured run

The [six-window runner at `9a4320b`](https://github.com/851-labs/foreign-views/tree/9a4320b503cb571b0ef88d3b6b00319e7395b5df/benchmarks/launch) ran on an Apple M4 Max with 36 GiB on AC power, power mode 2, macOS 27.2.1, SDK 27.3, Swift 6.4.4, Bun 1.4.5, React 19.3.1 and Solid 1.9.21. The display reported 2× scale and a 120 Hz maximum. Each cell shows the median of 12 fresh processes. Brackets show the observed range.

| Window | Key window, ms | Text upper bound, ms | Settled MiB | Bundle MiB |
| --- | ---: | ---: | ---: | ---: |
| AppKit | 166 [155–175] | 238 [227–266] | 19.4 [19.1–19.7] | 1.52 |
| TSAppKit | 183 [172–190] | 246 [238–256] | 29.3 [29.1–29.8] | 88.13 |
| SwiftUI | 164 [156–179] | 236 [228–242] | 20.6 [20.3–20.9] | 1.52 |
| TSSwiftUI | 193 [173–198] | 258 [248–270] | 30.7 [30.5–31.0] | 88.13 |
| React | 196 [174–198] | 259 [248–268] | 31.9 [31.7–32.3] | 88.26 |
| Solid | 192 [183–201] | 260 [252–274] | 31.6 [31.3–31.8] | 88.16 |

Across 84 capture launches including warmups, all 252 samples showed the same 325 × 55 pixel mask with 4,984 dark pixels. Every first request already showed the label. We can say the label was visible by that sample. The setup and first image took another 76–86 ms after activation in the median capture run for each variant. Inferring blank-window duration by subtracting the first two columns would be misleading.

The other 84 processes ran without capture. The TypeScript implementations added roughly 10–11 MiB of physical footprint. Median idle CPU was 0.4–0.5% of one core for this one-second sample, versus 0.02% for the two references. The 86–87 MiB difference in file size includes the standalone Bun runtime. For an app that can run with JavaScriptCore, see the [smaller Swift-hosted alternative](embedded.md#compare-the-hosts).

The first launch of each newly built app was substantially slower. Its text sample landed at 365–367 ms for the references and 903–927 ms for Bun. Those are single warmup observations. The second launches were close to the ranges above. This experiment did not control the OS caches or isolate the cause.

## Pulse

`bun run bench:pulse` measures updates, CPU use and packet sizes. `bun run bench:pulse:frames` repeats the workload with per-window ScreenCaptureKit samples. Each takes around eight minutes on this Mac. Add `--smoke` to either command for a short correctness pass. The [runner](../benchmarks/pulse/run.ts) keeps the two modes in separate `.build/bench/pulse-cpu.json` and `.build/bench/pulse-frames.json` files, with a `-smoke` suffix for short runs.

The two JSX entries run the apps’ [React](../apps/pulse/App.tsx) and [Solid](../apps/pulse-solid/App.tsx) sources. The [handwritten reference](../benchmarks/pulse/Reference.swift) uses SwiftUI state, the same score, matched colors and dimensions, a native slider, the same shortcuts and the same animation targets. All three display the 826 × 446 point window on the same screen. The Swift version uses a main-run-loop Timer for playback. Each Bun version uses its worker timer.

### A trial

Each app enables the accessibility environment on its own SwiftUI root. The benchmark builds the Foreign Views host with `FOREIGN_VIEWS_ACCESSIBILITY_TESTING` in a separate SwiftPM scratch directory. This leaves normal builds and system settings alone. The [driver](../benchmarks/pulse/Measure.swift) finds the [real buttons and slider](../benchmarks/pulse/Commit.swift) once and invokes their in-process accessibility actions. It waits at least 190 ms after each edit for animation and 550 ms after setting the slider. Three rounds put each app first once.

Early trials with locally synthesized mouse events occasionally failed to produce a button action, even in a key window. Those trials failed validation. The accessibility protocol avoids the synthetic event queue and measures from the action call, excluding pointer hit testing and gesture recognition.

1. Toggle the first Coral pad 101 times. Reset the score.
2. Shift the pattern 101 times. Reset the score again.
3. Set the slider to 120 BPM. Play for just over six seconds, targeting 48 ticks at 125 ms. Pause, let the animation finish and check for another second with no updates.

The first edit of each kind is separate from the following 100 per trial. The first shift occurs after the pad workload. For subsequent inputs the summary pools all 300 observations per action and implementation. A failed assertion stops the run and preserves completed trials. Retain the JSON to compare machines or commits.

### Where the clocks stop

- **Write** starts just before invoking the control. Swift reports after assigning state. The two TypeScript implementations [report](../benchmarks/pulse/record.ts) after the synchronous Swift model update returns. These are distinct milestones. Both precede the complete redraw. Only the TypeScript apps report packet bytes, changed properties and encoding and native submission times.
- **Main CPU** covers CPU time on the main thread across the edit and wait interval, including layout and animation. The raw interval records any wakeup delay. **Playing CPU** and **idle CPU** cover the entire process as a percentage of one logical core. Use the uncaptured run for resource comparisons.
- **Motion** uses the first sampled frame where every changed pad has moved at least 10/255 of the way toward its new color. **Matched** requires all 64 within 20/255 of the expected state. [The sampler](../benchmarks/pulse/Frames.swift) projects four pixels per pad onto the dark-to-lit color ramp. It checks the selected step separately. During playback it checks that the score stays unchanged and records every new cursor position.
- **Display time** is the window server’s timestamp on a complete app-window sample. The interval starts at dispatch, so hardware input delay and physical scan-out are outside the test. A gap in a static view does not imply a dropped frame. The playback summary counts unobserved steps and step intervals longer than 1.5 times the intended period. Treat differences of less than one sample interval as unresolved.

The sampler requests this process’s Pulse window only. It discards pixels after extracting the state. Both modes check the number of updates, the [score](../apps/pulse/model.ts), the final commit sequence and parity of packet sizes for deterministic edits. Only the sampled run verifies the pixels. System settings such as Reduce Motion remain untouched.
