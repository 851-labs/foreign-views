# Does the parent slow down Mail’s AppKit table?

These measurements used the original [Mail](mail-table.md) SwiftUI shell and its app-local module. The reusable version now ships in the SDK. A developer starting from scratch can also put the same [table](../packages/native/Sources/ForeignViewsNative/SummaryList.swift) directly in an AppKit stack. This experiment measures the cost of that choice. Both versions use one TypeScript worker, the same 145 synthetic messages, the same reusable AppKit cells and a native status label. The only change in the [window builder](../benchmarks/mail/window.ts) is the parent.

## How to reproduce it

```sh
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:mail
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:mail:frames
```

Run on a Mac with a visible, active display. Each command builds an optimized host and opens six pairs of fresh processes, alternating which parent goes first. Use `--rounds=1` for a quick correctness check. Keep the benchmark window in front. Save the JSON in `.build/bench/mail.json` and `.build/bench/mail-frames.json` before another run. Each includes the environment, fixture hash, summary and per-process observations.

The [frame observer](../benchmarks/mail/frames/native/Observer.swift) uses ScreenCaptureKit’s current-process window list and filters to its own synthetic window. It requests no audio or cursor. The [pixel sampler](../benchmarks/mail/frames/native/WindowFrames.swift) keeps only timing, a highlight index, an ink count and a sparse digest of the message area. It writes no video, screenshots or user content. Run the submission test alone if window capture is unavailable.

## Results

The [measured revision](https://github.com/851-labs/foreign-views/tree/d2b8dc2/benchmarks/mail) on December 16, 2026, used an Apple M4 Max, macOS 27.2.1, Swift 6.4.4, Bun 1.4.5 and a measured 120 Hz display link. Each column summarizes six runs. Times are medians of per-process statistics. The first key is separate. For repeated keys we use the median and nearest-rank 95th percentile of the remaining samples. Counts are totals unless stated.

| Display submission | AppKit parent | SwiftUI parent |
| --- | ---: | ---: |
| Worker starts window → first layout acknowledgement | 173.71 ms | 181.92 ms |
| Mount bytes | 17,479 | 17,439 |
| Idle CPU, % of one core | 0.35% | 0.36% |
| Physical footprint before / after scrolling | 37.18 / 39.03 MiB | 38.65 / 40.46 MiB |
| Adjacent scroll, median / p95 | 2.24 / 3.16 ms | 2.25 / 3.75 ms |
| Large jump, median / p95 | 3.22 / 3.94 ms | 3.04 / 4.05 ms |
| Submissions after target, both sequences | 3 / 1,440 | 5 / 1,440 |
| First arrow, highlight / worker reply | 2.96 / 4.15 ms | 3.55 / 5.44 ms |
| Next 99 arrows, highlight median / p95 | 2.79 / 3.11 ms | 2.78 / 3.06 ms |
| Next 99 arrows, worker reply median / p95 | 3.27 / 3.74 ms | 3.69 / 4.19 ms |
| Mean outbound bytes per key | 238.09 | 238.09 |
| Worker commits during scrolling | 0 | 0 |

Each host passed 14,268 visible cell checks, including 4,056 partial rows. Each observed the same cell being used for a different message 6,384 times. Native accessibility selection and activation succeeded in each process.

| Window-server observations | AppKit parent | SwiftUI parent |
| --- | ---: | ---: |
| Empty window → first readable message | 17.46 ms | 16.95 ms |
| First arrow → highlight | 19.39 ms | 17.42 ms |
| Next 59 arrows, median / p95 | 7.59 / 13.35 ms | 7.46 / 12.95 ms |
| Median changed frames in 120 scroll steps | 111 | 111 |
| p95 interval between changed frames | 10.86 ms | 10.79 ms |
| Long intervals over 12.5 ms | 6 / 656 | 2 / 657 |
| Longest observed interval | 18.39 ms | 18.36 ms |

All 720 highlights appeared in the expected position. The p95 difference between parents was about 0.4 ms, below one 8.33 ms refresh interval. There is no clear visible winner here. Choose the parent for layout and keep scrolling and keyboard selection inside the AppKit table. Rendering a full message body would add work outside this fixture.

## Where the timers stop

**Display submission.** In [the first pass](../benchmarks/mail/native/Probe.swift), the table mounts populated. The initial timer starts on the worker after preparing the dataset and constructing views. It ends when the worker receives the native probe’s acknowledgement that layout ran and a cell exists. It excludes process startup. We sample physical footprint and one second of process CPU before starting the display link.

The probe drives 120 adjacent offsets spanning the entire list, then 120 large jumps in a fixed permutation. It times each move through layout, `displayIfNeeded()` and `CATransaction.flush()`. A late submission finishes after the display link’s [targetTimestamp](https://developer.apple.com/documentation/quartzcore/cadisplaylink/targettimestamp). We count a long target gap above 1.5 times the median of 24 calibration intervals. Neither count establishes what the panel displayed.

One hundred down-arrow events go directly to the focused table. We measure native selection submission and the longer trip through the worker separately. The latter includes the Mail reducer, updating read state, the reply over FFI, and submitting the new status label. The next key waits for the reply. This checks active scrolling when the selection leaves the viewport. It excludes hardware input delay and OS event delivery before the table receives the key.

**Window-server frames.** In [a second set of processes](../benchmarks/mail/frames/window.ts) the window opens empty. First content runs from the native fill request through the first sample with a blue highlight and bright sender text. The keyboard test moves up and down across the first five rows 60 times so the highlight can be located at known coordinates. It records the first matching frame’s [displayTime](https://developer.apple.com/documentation/screencapturekit/scstreamframeinfo/displaytime) relative to the injected event. The next key waits for both a matching frame and the worker acknowledgement.

The observer then requests 120 adjacent positions on display-link ticks. It compares sparse samples of the message area and measures intervals between changed frames, excluding the status label and scroller. Capture can coalesce or miss changes and introduces extra work. Some neighboring messages have similar contents. Long observed intervals can arise anywhere along this path. GPU frame losses require separate profiling. This experiment cannot measure physical panel latency.

## Correctness checks

- Match the 400 × 471 point viewport, visible sender and selection. Reject a blank final viewport even if the requested offset was reached.
- Replay both scroll sequences outside the timed pass. Inspect cells already created by AppKit, including partially visible rows. Compare each accessibility value against the fixture and check reused cells, keyboard focus and selection.
- Verify that scrolling produces no worker commits. Each accepted key updates the table and status in a single commit.
- Select with the accessibility API, activate a cell, flag it through its menu, narrow the results, invoke a stale menu, restore the results and reverse the sort order. Verify the selected message is visible.

This test exposed a full viewport of empty space after the last record when the populated table attached to an AppKit stack. [SummaryTableView](../packages/native/Sources/ForeignViewsNative/SummaryList.swift) now remeasures its rows when the clip height changes. The [SDK table test](../packages/native/Tests/ForeignViewsNativeTests/AppKitTests.swift) also checks the lower edge after resizing.

These measurements isolate two parents of an AppKit table. They do not compare the demo’s default SwiftUI list, full reader layout, React or Solid rendering, or a separate handwritten app. Hands-on VoiceOver and Switch Control checks remain open before changing Mail’s default.
