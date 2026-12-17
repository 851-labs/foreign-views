# Measuring AppKit row reuse

**Decision for FV-08** · Keep view reuse enabled for the AppKit table. On this Mac it reduced expensive cell construction and the time spent submitting large jumps. Leave Mail’s existing [SwiftUI message list](../apps/mail/src/App.tsx) in place. The experiment compares the same AppKit table with reuse off and on. It does not compare two complete Mail implementations or establish parity for rich message rows and assistive technology.

## Reproduce

Run `bun run bench recycling` in a logged-in macOS session. The [driver](../benchmarks/recycling.tsx) takes the 145 deterministic messages in Mail’s synced inbox, with columns for ID, sender, subject and date. Plain TypeScript, React and Solid must send identical mount bytes and agree on selection. The [optimized Swift fixture](../benchmarks/recycling.swift) applies the actual mount packet via the registry and AppKit root in a nonactivating 800 × 431 pt window. Each mode runs in five fresh processes, alternating order. Full results including samples go to `.build/bench/recycling.json`.

Each process warms up with 12 end-to-end jumps, then makes 120 small steps and 120 large jumps. It checks visible cell strings, row identity and accessibility text after each step, including partially visible rows. It then sends 100 down-arrow events to the focused table, selects a row through AppKit accessibility, narrows the inbox to one message, clears search, reverses the order and selects a second record through accessibility. A delayed selection for the old revision must be ignored by the worker.

## Results

Apple M4 Max, macOS 27.2.1, arm64, Bun 1.4.5. Medians across five processes per column. Paired values are the medians of process medians and process p95s.

| Measurement | Fresh views | Reuse |
| --- | ---: | ---: |
| Mount packet | 9,545 bytes | 9,544 bytes |
| Mount through display submission | 28.10 ms | 28.28 ms |
| Cell requests through scroll | 9,188 | 9,188 |
| Cells constructed | 9,188 | 68 |
| Row views constructed | 2,297 | 17 |
| Small step | 1.94 / 2.61 ms | 0.86 / 1.22 ms |
| Large jump | 19.41 / 20.33 ms | 4.92 / 5.68 ms |
| First key | 0.41 ms | 0.20 ms |
| Subsequent keys | 2.17 / 2.52 ms | 0.92 / 1.10 ms |
| Scroll callbacks to the worker | 0 | 0 |
| Process footprint increase after mount | 6.53 MiB | 6.45 MiB |
| Process footprint increase after scrolling | 59.44 MiB | 11.86 MiB |

The configuration encodes `true` or `false`, accounting for the one-byte difference. Timing starts just before packet application, changing the clip origin or calling `keyDown`. It ends after layout, `displayIfNeeded` and a Core Animation flush. Validation is outside that interval. This measures main-thread work through submission. It excludes system input delivery, compositor presentation and the JS worker. Do not infer screen FPS or dropped frames. Memory is a snapshot of the whole process’s physical footprint relative to its empty window during a tight replay. Cache retention and pending display work affect the result.

## What the run caught

The first implementation retained a selected message’s key on reorder but let a visible selection disappear offscreen. The [fix and regression test](../packages/native/Tests/ForeignViewsNativeTests/AppKitTests.swift) also cover the opposite case. If the user scrolled away first, an update must respect that position. [Worker tests](../packages/appkit/tests/views.test.ts) exercise old revisions and detached callbacks.

All ten runs retained keyboard focus and routed both accessibility selections to the correct key and revision. The fixture checked the table role, row and selected-row lists, visible rows, and exposed text. It did not run VoiceOver or Switch Control. Before switching the Mail UI, check actual speech and scanning with a person using those tools. Follow a selected message through search, recycling and reordering. Check its announced sender, subject, unread and flag status. Verify that selection and activation still target the same message, and that focus can leave the table and return to it. Do not use a passing protocol check as a substitute for that session.
