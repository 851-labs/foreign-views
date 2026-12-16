# Should Pulse precompile static JSX?

**Decision for FV-07** · Keep the experiment in [benchmarks/static](../benchmarks/static). On this screen React skipped 18 host checks per edit, saving about 1–2 µs. Solid edits were effectively unchanged and its initial mount got a little slower. Neither renderer sent fewer bytes. The SDK would have to maintain another compiler pass and its source locations across changes to TSX, both framework compilers and hot reload. These results do not justify that cost.

## Reproduce

```sh
bun run bench:static
bun run check:static
```

The [transform](../benchmarks/static/compile.ts) works on disposable copies of [both Pulse apps](comparison.md). It recognizes named imports of seven host types with primitive literals or exported primitive constants from Pulse's score module. It skips handlers, refs, keys, bindings, spreads and dynamic expressions. In React, it lifts eligible JSX elements to module scope. In Solid, it freezes static props and constructs fresh hosts inside the current reactive owner. Sharing a mounted instance across multiple parents would be incorrect. Each version had 12 eligible subtrees comprising 15 source tags.

The [replay](../benchmarks/static/run.ts) compares all four 234-node trees before and after each of 94 inputs, including every pad, mute, column, tempo, play, pause and reset. It checks child order, wire properties, handler names and stable handles within each tree. Separate instrumented runs check node, property, command, packet and byte counts. A React toggle went from 108 to 90 checks, while Solid stayed at 4. Both still sent 76 bytes.

The [live edit check](../benchmarks/static/refresh.ts) changes a static title size and a dynamic Reset handler in native windows and then reverts both. It verifies a modified pad, tempo, playhead and the behavior of the new and restored handlers. All four cases passed. React retained the original pad handle. Solid recreated it and restored the values with [opt-in refresh state](session.md). This experiment does not preserve the original file locations for every hoisted expression.

## Measurements

Apple M4 Max, macOS 27.2.1, Bun 1.4.5, React 19.3.1 and Solid 1.9.21. Three fresh production processes ran seven paired rounds each, alternating run order. Each operation used 64 warmups and 256 measured samples per variant per round. Times below are the medians of the 21 round medians and p95s. Change is the median percentage change within pairs, so it can differ from the ratio of the displayed medians. The last column counts pairs where the transformed median was lower.

| Renderer | Operation | Original median / p95 (µs) | Static median / p95 (µs) | Paired change | Faster |
| --- | --- | ---: | ---: | ---: | ---: |
| React | Mount | 126.87 / 147.71 | 125.83 / 150.21 | ≈0% | 11/21 |
| React | Toggle pad | 66.92 / 80.54 | 65.50 / 82.17 | -1.9% | 21/21 |
| React | Mute / unmute | 66.75 / 85.00 | 65.29 / 80.67 | -2.4% | 21/21 |
| React | Tempo | 66.69 / 79.79 | 65.13 / 79.38 | -2.3% | 21/21 |
| React | Move cursor | 70.60 / 84.00 | 69.21 / 82.50 | -2.2% | 21/21 |
| React | Shift pattern | 88.21 / 104.96 | 86.79 / 105.17 | -1.6% | 21/21 |
| Solid | Mount | 277.31 / 354.92 | 280.52 / 372.92 | +1.1% | 0/21 |
| Solid | Toggle pad | 14.08 / 18.62 | 14.13 / 18.79 | +0.2% | 9/21 |
| Solid | Mute / unmute | 15.33 / 19.92 | 15.21 / 20.50 | +0.7% | 8/21 |
| Solid | Tempo | 1.08 / 1.62 | 1.08 / 1.62 | +0.0% | 9/21 |
| Solid | Move cursor | 15.65 / 20.83 | 15.67 / 21.25 | +0.3% | 9/21 |
| Solid | Shift pattern | 152.27 / 184.08 | 152.83 / 184.00 | +0.2% | 9/21 |

Timing covers mount or event dispatch through packet encoding. It excludes root construction, event lookup, compilation, FFI, Swift, layout and display. The first transform in each process took 23–24 ms and the second 6–7 ms. React always compiled first, so do not compare the compilers using those times. Each invocation writes environment details and individual rounds to `.build/bench/static.json`. See the [renderer comparison](comparison.md) for the shared workloads.
