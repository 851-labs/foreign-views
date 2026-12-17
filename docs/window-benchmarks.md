# Comparing a TypeScript window with Swift

This comparison answers two questions about a small Mac app. How long does it take to open the same window, and how much memory does it keep? The next workload uses Pulse to measure interaction costs.

Both benchmarks deliberately activate windows to measure presentation. Run them in a dedicated test session. The runners require the explicit `FOREIGN_VIEWS_VISIBLE_TESTS=1` opt-in shown in each command.

## A single label

Run `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch` from the checkout in a logged-in Mac session. Allow about six minutes. The command brings many short-lived windows to the front, so leave the Mac on an active display. Keep other builds and captures off during the run. Use `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --smoke` for one process per variant and mode. That checks correctness without producing comparable timings.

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

### Compare two runtimes

Use `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --jsc` for the same six apps plus the four TypeScript entries built with [system JavaScriptCore](standalone.md). This runs ten variants, with 20 measured rounds and two warmups per mode. Allow about 13 minutes for 440 fresh processes. The results go in `.build/bench/launch-jsc.json`. Adding `--smoke` runs 20 processes total and writes `launch-jsc-smoke.json`.

The JavaScriptCore variants load their compiled scripts in a linked Swift executable. The Bun variants bundle their code and use a dynamic library. Both build paths prepend the same launch observer outside the entry, so all four pairs run identical application source. The Swift references use the same observer.

### What the clock measures

Each pass discards two warmup rounds, then rotates the programs through all launch positions twice. Each launch gets a fresh process with warm filesystem caches. The parent reads the same Mach clock as the child just before spawning the packaged executable. This excludes Finder and Launch Services. Results include process setup, framework initialization, the app’s own code and the measurement library.

- **Key window** ends when AppKit announces that the window became key. A user could still be looking at a blank window.
- **First ink** records the first returned image with a dark shape near the center whose width, height and pixel count fall in [the expected ranges](../benchmarks/launch/label.ts). An opening animation can move the text several pixels. This earlier measurement can include a partial frame and cannot prove which text was drawn.
- **Verified text** uses the return time of the first sample in a final uninterrupted run of matching pixels. The probe observes for at least 400 ms after the key-window notification, requiring three or more consecutive matches at the end. It counts back to the first stable sample. An earlier method stopped at any three matching requests. In one trial, a repeated animation frame passed that check one pixel above the final glyphs. We discarded that run. The [probe](../benchmarks/launch/Measure.swift) requests only this app’s window, checks white background samples, finds the centered text and compares the dimensions, position, ink count and dark-pixel mask hash with the SwiftUI reference. It records the start and end of every request and discards the images. This is an upper bound that includes capture startup and image delivery. It cannot establish the first physical display frame.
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

### The same source on Bun and JavaScriptCore

A [second run at `751a617`](https://github.com/851-labs/foreign-views/tree/751a617082c77adf8d3c9b09a4ee617285fc9ab9/benchmarks/launch) added four JavaScriptCore (JSC) builds. All 440 processes passed. The hardware and toolchain were the same as above. We ran 20 measured launches for each row in each mode. Timing cells give median / p95 in milliseconds. Footprint and idle CPU are medians with capture off. Compare rows within this run, since the host and image checks changed after the first experiment.

| Window | Key, ms | First ink, ms | Verified text, ms | Footprint, MiB | Idle CPU | Bundle, MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AppKit | 154 / 161 | 228 / 244 | 228 / 244 | 22.1 | 0.02% | 1.52 |
| TSAppKit | 179 / 183 | 252 / 258 | 252 / 258 | 31.7 | 0.51% | 88.14 |
| JSCAppKit | 162 / 169 | 242 / 254 | 443 / 455 | 25.8 | 0.02% | 3.81 |
| SwiftUI | 150 / 159 | 231 / 244 | 231 / 244 | 23.2 | 0.02% | 1.52 |
| TSSwiftUI | 188 / 193 | 264 / 267 | 264 / 267 | 33.1 | 0.43% | 88.14 |
| JSCSwiftUI | 173 / 178 | 252 / 259 | 450 / 462 | 27.5 | 0.02% | 3.81 |
| React | 192 / 199 | 267 / 269 | 267 / 269 | 34.4 | 0.48% | 88.26 |
| JSCReact | 175 / 181 | 255 / 266 | 452 / 467 | 28.9 | 0.02% | 3.94 |
| Solid | 191 / 201 | 263 / 268 | 263 / 268 | 33.9 | 0.51% | 88.17 |
| JSCSolid | 174 / 178 | 252 / 256 | 450 / 458 | 27.9 | 0.02% | 3.83 |

- **Size and memory.** The JavaScriptCore apps used 3.81–3.94 MiB on disk, saving about 84 MiB each for these fixtures. Median footprint was 5.5–6.0 MiB lower than the corresponding Bun builds. The handwritten Swift apps still had the smallest footprint. An idle observation lasts only one second.
- **Appearance.** All 220 capture launches, including warmups, already showed a plausible label on the first returned sample. For Swift and Bun the first sample also matched the stable reference. In the 80 measured JavaScriptCore launches the glyph position or shape changed between samples. The delay from plausible ink to a final match was 195–209 ms. Do not count this interval as time spent looking at a blank window.
- **Validation.** The sampler checked 2,419 images. All final sequences matched the reference glyph mask. The [regression test](../tools/tests/window-benchmarks.test.ts) covers both a repeated intermediate frame and an early match followed by motion. These results include window presentation behavior and observer startup. They cannot isolate the cost of executing JavaScript.

Try [the smaller build](standalone.md) when the app uses local UI and compiled services. Keep Bun for applications that depend on Bun or Node facilities. The label only measures startup. [Pulse](#pulse) exercises the same runtimes during editing and playback.

## Pulse

`FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse` measures updates, CPU use and packet sizes. `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --frames` repeats the workload with per-window ScreenCaptureKit samples. Each takes around eight minutes on this Mac. Add `--smoke` to either command for a short correctness pass. The [runner](../benchmarks/pulse/run.ts) keeps the two modes in separate `.build/bench/pulse-cpu.json` and `.build/bench/pulse-frames.json` files, with a `-smoke` suffix for short runs.

The two JSX entries run the apps’ [React](../apps/pulse/src/App.tsx) and [Solid](../apps/pulse-solid/src/App.tsx) sources. The [handwritten reference](../benchmarks/pulse/Reference.swift) uses SwiftUI state, the same score, matched colors and dimensions, a native slider, the same shortcuts and the same animation targets. All three display the 826 × 446 point window on the same screen. The Swift version uses a main-run-loop Timer for playback. Each Bun version uses its worker timer.

### Compare Pulse on two runtimes

Add `--jsc` to both Pulse commands to include the [React](../benchmarks/pulse/jsc-react.ts) and [Solid](../benchmarks/pulse/jsc-solid.ts) variants under JavaScriptCore. Each pass takes about 21 minutes and writes `.build/bench/pulse-jsc-cpu.json` or `.build/bench/pulse-jsc-frames.json`. The five variants rotate through all launch positions. This gives 25 launches and 5,050 measured edits per pass. A smoke run uses five launches and 30 edits.

All four TypeScript apps use the same Pulse components and the same update protocol. Under Bun the observer gets numbers via FFI. Under JavaScriptCore a [test executable](../benchmarks/windows/ObserverMain.swift) receives a bounded JSON record on the script queue. It timestamps the record before decoding it. Constructing that record counts toward write latency. Decoding it can contribute to process CPU. Neither operation counts toward the native submission timer. Use the visual and resource comparisons to compare whole apps. A write-time difference can include the observation method.

### A trial

Each app enables the accessibility environment on its own SwiftUI root. The benchmark builds the Foreign Views host with `FOREIGN_VIEWS_ACCESSIBILITY_TESTING` in a separate SwiftPM scratch directory. This leaves normal builds and system settings alone. The [driver](../benchmarks/pulse/Measure.swift) finds the [real buttons and slider](../benchmarks/pulse/Commit.swift) once and invokes their in-process accessibility actions. It waits at least 190 ms after each edit for animation and 550 ms after setting the slider. Three rounds (five with `--jsc`) put each app first once.

Early trials with locally synthesized mouse events occasionally failed to produce a button action, even in a key window. Those trials failed validation. The accessibility protocol avoids the synthetic event queue and measures from the action call, excluding pointer hit testing and gesture recognition.

1. Toggle the first Coral pad 101 times. Reset the score.
2. Shift the pattern 101 times. Reset the score again.
3. Set the slider to 120 BPM. Play for just over six seconds, targeting 48 ticks at 125 ms. Pause, let the animation finish and check for another second with no updates.

The first edit of each kind is separate from the following 100 per trial. The first shift occurs after the pad workload. For subsequent inputs the summary pools all 300 observations per action and implementation (500 with `--jsc`). A failed assertion stops the run and preserves completed trials. Retain the JSON to compare machines or commits.

### Where the clocks stop

- **Write** starts just before invoking the control. Swift reports after assigning state. The TypeScript implementations [report](../benchmarks/pulse/record.ts) after the synchronous Swift model update returns. These are distinct milestones. Both precede the complete redraw. Only the TypeScript apps report packet bytes, changed properties and encoding and native submission times.
- **Main CPU** covers CPU time on the main thread across the edit and wait interval, including layout and animation. The raw interval records any wakeup delay. **Playing CPU** and **idle CPU** cover the entire process as a percentage of one logical core. Use the uncaptured run for resource comparisons.
- **Motion** uses the first sampled frame where every changed pad has moved at least 10/255 of the way toward its new color. **Matched** requires all 64 within 20/255 of the expected state. [The sampler](../benchmarks/pulse/Frames.swift) projects four pixels per pad onto the dark-to-lit color ramp. It checks the selected step separately. During playback it checks that the score stays unchanged and records every new cursor position.
- **Display time** is the window server’s timestamp on a complete app-window sample. The interval starts at dispatch, so hardware input delay and physical scan-out are outside the test. A gap in a static view does not imply a dropped frame. The playback summary counts unobserved steps and step intervals longer than 1.5 times the intended period. Treat differences of less than one sample interval as unresolved.
- **Phase** subtracts the intended elapsed time for each step from the interval since the Play action. A positive value includes any startup delay and subsequent slippage. The full runner reports this for the first step, step 32 and the last step written.

The sampler requests this process’s Pulse window only. It discards pixels after extracting the state. Both modes check the number of updates, the [score](../apps/pulse/src/model.ts), the final commit sequence and parity of packet sizes for deterministic edits. Only the sampled run verifies the pixels. System settings such as Reduce Motion remain untouched.

### Pulse baseline

The [baseline at `eff9c55`](https://github.com/851-labs/foreign-views/tree/eff9c55b073aef41061fd895c865811cfcb080d1/benchmarks/pulse) ran on the same Mac as the label experiment. All 18 processes passed. Each mode covered 1,818 measured edits and 27 setup actions. The captured pass processed 48,500 complete window samples. No sample failed the image checks. In a separate visual check, React and Solid matched pixel for pixel below the title bar. The SwiftUI reference differed by one device pixel in the positioning of some step headings. The pad grid matched.

These times describe a single edit. Each cell gives first-action median / later median / later p95 in milliseconds. The first median has just three observations. Write and main CPU use the uncaptured processes. Motion and matched use a separate set of captured processes.

| Action | Implementation | Write | Main CPU | Motion | Matched |
| --- | --- | ---: | ---: | ---: | ---: |
| Toggle | SwiftUI | 0.07 / 0.06 / 0.14 | 26.7 / 34.7 / 40.1 | 31.5 / 15.5 / 20.7 | 74.8 / 61.9 / 68.0 |
| Toggle | React | 1.88 / 0.61 / 0.98 | 196.3 / 197.2 / 202.7 | 59.8 / 52.2 / 56.6 | 112.3 / 61.4 / 66.7 |
| Toggle | Solid | 1.21 / 0.54 / 0.93 | 198.8 / 196.2 / 202.7 | 60.7 / 52.3 / 56.8 | 113.8 / 61.9 / 66.6 |
| Shift | SwiftUI | 0.08 / 0.05 / 0.07 | 63.6 / 65.0 / 70.1 | 31.1 / 28.7 / 34.4 | 76.5 / 79.0 / 85.0 |
| Shift | React | 0.97 / 1.57 / 2.08 | 191.1 / 198.1 / 203.0 | 59.3 / 63.6 / 68.0 | 114.7 / 116.9 / 120.9 |
| Shift | Solid | 1.25 / 1.61 / 2.07 | 195.1 / 197.0 / 202.8 | 63.8 / 65.0 / 68.9 | 118.1 / 117.7 / 121.8 |

The React and Solid packets matched in size for every deterministic action. The median toggle sent 76 bytes and the median shift sent 1,229 bytes. Their median native submit times stayed below 0.1 ms and 0.5 ms respectively. Main thread CPU occupied almost the whole measurement interval. This includes animation and work that may overlap the start of the next edit. A sample of the React process showed repeated size and alignment queries through SwiftUI padding and frame modifiers.

| Implementation | Steps written, each pass | Steps seen | Step interval p95, ms | Sample interval p95, ms | Playing CPU | Idle CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SwiftUI | 144 | 144 | 125.3 | 132.4 | 39.1% | 0.02% |
| React | 141 | 141 | 131.2 | 134.1 | 95.7% | 0.07% |
| Solid | 141 | 141 | 129.6 | 135.2 | 96.0% | 0.09% |

Each app targeted 144 steps across three trials. The captured cursor showed every step the app wrote. React and Solid each wrote one fewer step per trial. By step 32 their captured write times were 53–61 ms later than the ideal four-second mark. The Swift reference was 9–10 ms late at the same point. Intervals, playing CPU and idle CPU come from uncaptured runs except the sample interval column, which measures the gaps between observed cursor changes.

### Keeping time

The [repeating clock](../packages/core/src/interval.ts) now schedules each wakeup against a monotonic deadline. When a callback runs late, the next one still targets the original beat grid. A stalled worker skips missed deadlines instead of sending a burst of updates. [Clock tests](../packages/core/tests/clock.test.ts) exercise fractional periods and cancellation.

The [clock-only run](https://github.com/851-labs/foreign-views/tree/ad360c865e41a121fcbeab8eff70cabcf544f7c2/benchmarks/pulse) used the original native layout and event loop. We repeated both passes and checked 48,462 complete samples. Each timing column below gives the median of three trials. The first three measure how late the **write** occurred relative to Play in the captured trials. The final two use the separate CPU pass.

| Window | First step, ms | Step 32, ms | Step 48, ms | Steps seen / target | Later toggle main CPU, ms | Playing CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SwiftUI | 12.6 | 12.6 | 12.6 | 144 / 144 | 35.3 | 40.3% |
| React | 6.4 | 6.1 | 7.5 | 144 / 144 | 196.4 | 96.5% |
| Solid | 6.3 | 7.2 | 6.9 | 144 / 144 | 196.4 | 95.5% |

Both TypeScript windows wrote and displayed the last step in every trial. The 32nd step was within 10 ms of its target in every captured React and Solid trial. CPU demand remained high throughout the edits. That pointed to a separate issue in the native host.

### Let AppKit schedule the display

[This change](https://github.com/851-labs/foreign-views/commit/04e455a) cut median main-thread CPU per pad edit by **72%** in both TypeScript apps. Median playback CPU fell from 96.5% to 50.3% in React and from 95.5% to 50.7% in Solid. Both comparisons use the corrected clock.

A process sample during the earlier run showed repeated SwiftUI sizing and alignment work. In short exploratory builds, switching from manual window updates to AppKit’s own run loop reduced CPU use. Combining inset modifiers reduced it further. Disabling animations also saved work but changed the interaction, so both full runs kept the original animations.

The [scheduler](../packages/native/src/ForeignViewsNative/Scheduler.swift) now lets AppKit coordinate input, layout and display in worker applications. A timer yields back to the launcher for signals and worker exits. The [renderer](../packages/native/src/ForeignViewsNative/Renderer.swift) expresses four edges as a single set of insets and skips redundant frame modifiers on controls that already size their contents. The direct, main-thread Bun path retains its short event waits. The full comparison tests the combined change. It cannot assign a fraction of the savings to each part.

[The repeat](https://github.com/851-labs/foreign-views/tree/411d2be5eec3b6fb7c69d5e2ecad460e148a6f5a/benchmarks/pulse) passed 18 trials with 1,818 edits per mode. It returned 48,494 complete samples with zero rejected or incomplete frames. As above, times in milliseconds are the first median / subsequent median / subsequent p95.

| Action | Implementation | Write | Main CPU | Motion | Matched |
| --- | --- | ---: | ---: | ---: | ---: |
| Toggle | SwiftUI | 0.06 / 0.06 / 0.12 | 23.5 / 34.5 / 39.1 | 36.6 / 15.5 / 20.7 | 80.4 / 62.1 / 68.3 |
| Toggle | React | 2.17 / 0.93 / 1.96 | 40.8 / 54.6 / 57.0 | 35.9 / 33.8 / 38.7 | 90.8 / 62.4 / 69.1 |
| Toggle | Solid | 1.30 / 0.83 / 1.74 | 44.4 / 54.2 / 57.0 | 34.0 / 33.5 / 38.7 | 88.9 / 62.7 / 68.5 |
| Shift | SwiftUI | 0.09 / 0.04 / 0.07 | 63.4 / 63.2 / 68.9 | 24.0 / 28.7 / 34.0 | 77.7 / 78.5 / 84.4 |
| Shift | React | 1.55 / 0.88 / 2.67 | 75.3 / 74.5 / 78.3 | 56.1 / 47.2 / 56.0 | 103.7 / 101.1 / 107.9 |
| Shift | Solid | 2.47 / 1.13 / 2.67 | 76.2 / 73.9 / 77.3 | 49.8 / 47.9 / 56.4 | 104.8 / 101.4 / 108.4 |

A typical toggle started moving after 33–34 ms, down from 52 ms in the clock-only run. It reached the target tolerance after 62–63 ms, about 1 ms later than before. A typical shift started moving after 47–48 ms, down from 63–64 ms, and reached the target in about 101 ms, down from 117–118 ms. The SwiftUI reference still showed motion earlier in both cases. The packet sizes stayed at 76 and 1,229 bytes for the median toggle and shift.

| Implementation | Steps written, each pass | Steps seen | Step interval p95, ms | Sample interval p95, ms | Playing CPU | Idle CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SwiftUI | 144 | 144 | 125.1 | 132.3 | 40.0% | 0.02% |
| React | 144 | 144 | 126.9 | 133.5 | 50.3% | 0.10% |
| Solid | 144 | 144 | 127.8 | 131.6 | 50.7% | 0.16% |

The captured cursor showed every expected step. The higher idle readings come from three one-second observations per implementation. Use a longer idle test for a power comparison.

In a separate visual check, we captured initial and final frames from both revisions with identical sRGB settings. All six before-and-after pairs matched below the top 32 points, across 8,207,136 RGB pixels. A first comparison mixed Display P3 and sRGB and was discarded. [Rendering tests](../packages/native/Tests/ForeignViewsNativeTests/StyleTests.swift) compare directional and fractional insets with the original layout. [Window tests](../tools/check/native/loop.ts) check launch notifications, focus through a resize and three edits, teardown, termination signals and worker exit status.

### Sustained interaction on both runtimes

The [five-window comparison](https://github.com/851-labs/foreign-views/tree/33aa6642d5665fe4004f0ded07987b686b6830ed/benchmarks/pulse) ran five rounds per pass with a different starting window each round. The CPU and captured passes each used 25 processes, 5,050 measured edits and 75 setup actions. The sampler returned 133,779 complete images, with no incomplete or rejected frames.

JSC denotes JavaScriptCore. Times in milliseconds are the first median / later median / later p95. Each row covers five first actions and 500 later actions per pass.

| Action | Implementation | Write | Main CPU | Motion | Matched |
| --- | --- | ---: | ---: | ---: | ---: |
| Toggle | Swift · SwiftUI | 0.07 / 0.07 / 0.14 | 26.9 / 36.7 / 41.9 | 32.0 / 15.7 / 20.7 | 77.6 / 61.9 / 68.2 |
| Toggle | Bun · React | 2.02 / 0.92 / 1.65 | 42.5 / 55.0 / 58.2 | 35.4 / 33.2 / 39.9 | 99.3 / 63.4 / 69.3 |
| Toggle | JSC · React | 1.80 / 1.44 / 2.89 | 43.0 / 53.8 / 57.8 | 42.7 / 33.8 / 40.2 | 102.7 / 63.6 / 69.2 |
| Toggle | Bun · Solid | 1.37 / 0.79 / 1.41 | 43.8 / 53.7 / 57.6 | 38.5 / 32.8 / 39.6 | 92.5 / 63.1 / 68.8 |
| Toggle | JSC · Solid | 1.03 / 0.82 / 2.08 | 42.7 / 55.4 / 58.5 | 39.0 / 33.6 / 39.4 | 96.7 / 62.9 / 69.7 |
| Shift | Swift · SwiftUI | 0.07 / 0.05 / 0.07 | 62.3 / 64.3 / 69.0 | 32.1 / 29.2 / 34.8 | 81.8 / 79.3 / 86.0 |
| Shift | Bun · React | 1.77 / 0.88 / 2.12 | 78.3 / 74.6 / 78.4 | 47.3 / 48.7 / 56.1 | 101.9 / 101.6 / 108.3 |
| Shift | JSC · React | 4.12 / 2.01 / 3.13 | 76.1 / 73.8 / 77.8 | 47.6 / 49.6 / 57.4 | 106.3 / 102.8 / 109.8 |
| Shift | Bun · Solid | 2.57 / 1.15 / 2.37 | 69.3 / 74.1 / 78.0 | 50.3 / 49.1 / 56.5 | 103.5 / 102.2 / 109.1 |
| Shift | JSC · Solid | 4.64 / 2.98 / 4.57 | 76.6 / 74.8 / 78.2 | 56.5 / 51.3 / 58.3 | 104.0 / 103.5 / 109.9 |

Switching a TypeScript app from Bun to JavaScriptCore changed the later median for a pad’s first motion by 0.6 ms in React and 0.9 ms in Solid. A shift changed it by 0.9 ms and 2.1 ms. Across five paired rounds, the largest difference between the two runtimes’ medians for motion or matched color was 4.4 ms. All of these differences are smaller than a single 8.3 ms capture interval at 120 Hz. This experiment cannot distinguish the runtimes on visible response.

The difference from the handwritten reference was larger. A typical pad showed motion in 15.7 ms with SwiftUI and 32.8–33.8 ms with TypeScript. The pads reached the target in 61.9 ms and 62.9–63.6 ms, respectively. On a full pattern shift the reference reached the target about 22–24 ms sooner. These timings include native layout and animation. They do not isolate runtime overhead.

| Implementation | Steps written, CPU / capture | Steps seen | Step interval p95, ms | Sample interval p95, ms | Playing CPU | Idle CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Swift · SwiftUI | 240 / 240 | 240 | 125.4 | 130.8 | 40.8% | 0.02% |
| Bun · React | 240 / 240 | 240 | 127.0 | 133.8 | 51.8% | 0.10% |
| JSC · React | 240 / 240 | 240 | 127.0 | 132.8 | 52.5% | 0.02% |
| Bun · Solid | 240 / 240 | 240 | 127.3 | 133.4 | 51.6% | 0.13% |
| JSC · Solid | 240 / 240 | 240 | 126.6 | 132.8 | 52.8% | 0.02% |

Each pass wrote all 1,200 expected steps. The sampled pass showed every one. Playing used 51.6–52.8% of a core in TypeScript and 40.8% in SwiftUI. The one-second idle observations are too short to estimate battery impact.

The four TypeScript builds produced matching counts of bytes, properties, commands and nodes across the deterministic edits, including the setup actions. The median sizes were 76 bytes per pad toggle and 1,229 bytes per shift. The recorded shift write took longer under JavaScriptCore in all five paired rounds for both renderers. [The instrumentation differs](#compare-pulse-on-two-runtimes), so the write comparison alone cannot tell us how much of the difference came from the runtime.

For this UI, pick a runtime based on [required APIs](standalone.md#choose-a-runtime) and [bundle size](#the-same-source-on-bun-and-javascriptcore). Faster first motion and lower playback CPU remain useful targets for both configurations.
