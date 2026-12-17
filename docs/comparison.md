# Pulse in React and Solid

Follow the [Pulse walkthrough](pulse.md) to try both windows side by side. The two apps share [the initial pattern, palette and timing rules](../apps/pulse/src/model.ts) and render the same SwiftUI controls. Their state and clocks run independently.

| Change | [React](../apps/pulse/src/App.tsx) | [Solid](../apps/pulse-solid/src/App.tsx) |
| --- | --- | --- |
| Toggle a pad | Replace one row and its pad array with `useState`. A stable callback lets memoized pads skip unchanged props. | Update a single store path. Affected native props read the updated pad through getters. |
| Move the cursor | Update the step index and pass each pad a flag indicating whether its column is active. | `createSelector` updates the previous and current columns when the step changes. |
| Play or change tempo | A `useEffect` keyed by play state and tempo owns the interval. | A `createEffect` reads tempo while playing and registers interval cleanup. |

## Verify the same output

Run `bun test ./apps/pulse/tests/parity.test.ts`. The [tests](../apps/pulse/tests/parity.test.ts) dispatch renderer events to all 64 pads and all 16 columns. They check the layout, accepted native properties, text, handler names, node identity within each tree and packet sizes. The renderers can assign different numerical IDs, so comparison follows parent and child order. Window titles identify the frameworks. The other window settings must match.

The tests also exercise mute, tempo rounding, shift, clear and reset. One check feeds two slider values and a button press into a single event batch. Repeating the resulting values must emit zero packets. The [clock replay](sdk.md#replay-time) starts both apps at step 16 at 120 BPM. At 124 ms no packets have been sent since pressing Play. At 125 ms both playheads wrap to step 1 and their packets have the same size. It also checks pause, tempo changes, reset and timer cancellation after unmount. Run `bun run check inspector` to exercise both real windows on system time.

The [static JSX experiment](static-jsx.md) also compares original and transformed versions of each screen, including live edits.

## Measure JS work

Run `bun run bench compare`. The [benchmark](../benchmarks/compare.ts) runs production React and the production Solid client in one Bun process. It prints a table and saves the runtime versions, sample counts and results in `.build/bench/comparison.json`.

On an Apple M4 Max with macOS 27.2.1, Bun 1.4.5, React 19.3.1 and Solid 1.9.21, React mounted and shifted the whole pattern faster. Solid spent less time on individual edits. Both produced 234 native nodes and sent one packet per action with matching byte counts.

| Operation | React median / p95 (µs) | Solid median / p95 (µs) | React checks | Solid checks | Bytes per action, both |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mount | 108.7 / 177.4 | 310.2 / 844.8 | — | — | 14,001 |
| Toggle pad | 44.0 / 67.0 | 21.3 / 35.0 | 108 | 4 | 76 |
| Mute or unmute | 38.1 / 52.4 | 21.2 / 31.4 | 106 | 9 | 162 |
| Change tempo | 31.4 / 37.8 | 2.2 / 3.4 | 106 | 2 | 22 |
| Move cursor | 39.0 / 50.1 | 21.2 / 33.0 | 122 | 16 | 143 |
| Shift pattern | 54.7 / 78.2 | 167.6 / 219.1 | 190 | 160 | 1,223.375 |

Each timing is the median of that statistic across five runs, converted from milliseconds to microseconds. Shift changes a different number of properties as the pattern rotates, so its average byte count is fractional. These figures describe the two Pulse implementations on this machine. Component boundaries, update patterns and system load all affect the result.

### Method

Mount measures the first render on a fresh root. Each edit series starts from a freshly mounted and paused sequence. The workloads toggle Coral 1, mute and unmute Mint, alternate between 144 and 108 BPM, jump between columns 5 and 1, or repeatedly shift all four tracks one step right. Each sample covers one event. The harness alternates which renderer runs first and collects 256 samples per operation and renderer after 64 warmups.

Timing includes synchronous dispatch, reactive or reconciliation work, native prop conversion and binary encoding into an in-memory receiver. Compilation, root creation, event lookup, unmounting, FFI, Swift model updates, SwiftUI layout and display are outside the timed region.

A separate pass replays 16 edits per workload and checks both trees after every edit. The reported counts are means per action. The **checks** column counts host nodes considered for a property diff, including a slider already changed by native input. One node counts once per flush even if several properties changed. The count excludes component executions and native drawing. Mount creates the initial tree, so this column is empty. **Commands**, **properties** and **bytes** measure the output of the shared binary bridge. A checked node can produce no output when all its native values are unchanged.
