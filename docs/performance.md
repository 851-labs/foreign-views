# Measure the renderers and the bridge

For the proposed comparison with handwritten SwiftUI and other desktop frameworks, see the [macOS benchmark plan](benchmark-plan.md).

Choose a benchmark for the stage you want to measure. Run them in the checkout with inspection and debug tracing disabled. These samples were collected on an Apple M4 Max running macOS 27.2.1, Bun 1.4.5, and Swift 6.4.4. Hardware, workload, and system activity affect timings.

## AppKit tables and compiler experiments

- `bun run bench edits` changes one visible four-column row in [Logbook](appkit.md#edit-by-key) at 100 to 100,000 records. The largest table needed 7,062,863 bytes to mount. The largest edit took 291 bytes. In one run the median Swift apply at 100,000 rows took about 0.09 ms and the following layout and display submission about 0.14 ms. The [driver](../benchmarks/edits.ts) checks that another cell stays mounted and the selection survives.
- `bun run bench recycling` compares cell reuse against fresh cell construction in a real AppKit table. The [experiment](recycling.md) covers large jumps, small steps, input, selection and accessible row values. Submission to the window server cannot tell when the panel displayed a pixel.
- `bun run bench static` compares the [static JSX experiment](static-jsx.md) with the stock renderers. The React savings were small and the Solid measurements were mixed. The SDK keeps the original compilation paths.

## React and Solid on the same UI

`bun run bench compare` runs both implementations of [Pulse](pulse.md) in production mode. The two versions mount 234 native model nodes each. The [comparison harness](../benchmarks/compare.ts) replays the same actions and checks the resulting trees. It writes `.build/bench/comparison.json`.

These medians include JavaScript dispatch, framework updates, and binary encoding. They exclude compilation, root creation, event lookup, FFI, Swift model mutation, SwiftUI layout, and display. The table uses the median of the five runs in [the comparison report](comparison.md), converted to milliseconds. Each run alternated React 19.3.1 and Solid 1.9.21, with 64 warmups and 256 samples per renderer and workload.

| Action | React median | Solid median | React nodes checked | Solid nodes checked | Mean bytes per renderer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mount | 0.1087 ms | 0.3102 ms | — | — | 14,001 |
| Toggle pad | 0.0440 ms | 0.0213 ms | 108 | 4 | 76 |
| Mute / unmute | 0.0381 ms | 0.0212 ms | 106 | 9 | 162 |
| Tempo | 0.0314 ms | 0.0022 ms | 106 | 2 | 22 |
| Move cursor | 0.0390 ms | 0.0212 ms | 122 | 16 | 143 |
| Shift pattern | 0.0547 ms | 0.1676 ms | 190 | 160 | 1,223.375 |

Checks count host nodes considered for a patch. Freshly created nodes during mount have no previous values to compare. In this run Solid checked fewer nodes for a single pad edit, and React spent less time shifting the entire pattern. Both emitted the same number of bytes for each workload. The shift figure averages over a full 16-step cycle. These results describe these implementations, with independent clocks and the same control layout. See [the comparison methodology](comparison.md) for the workload definitions.

## Changing one label

`bun run bench` runs the React fixture and the optimized native package. The [fixture builder](../benchmarks/native.ts) enables test access in a separate `.build/bench/native` directory so the Swift program can call the same internal decoder as an app. It writes `.build/bench/results.json`. Each row contains a horizontal stack, two labels, and a switch. One enclosing vertical stack holds all rows. The last switch changes its row’s four-byte label from `95.6` to `95.7` and back. The input control already has the new native value.

| Rows | Old JSON bytes | Old JSON decode | Patch bytes | React + encode, median | React + encode, p95 | Swift patch, median |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 374 | 0.030 ms | 23 | 0.011 ms | 0.048 ms | 1.292 µs |
| 100 | 31,762 | 1.971 ms | 23 | 0.017 ms | 0.029 ms | 1.042 µs |
| 1,000 | 322,012 | 15.950 ms | 23 | 0.059 ms | 0.074 ms | 0.917 µs |
| 5,000 | 1,632,012 | 80.911 ms | 23 | 0.180 ms | 0.277 ms | 1.000 µs |
| 10,000 | 3,269,512 | 161.374 ms | 23 | 0.366 ms | 0.537 ms | 1.000 µs |

[The JavaScript benchmark](../benchmarks/run.tsx) measures a synchronous React event through packet creation using an in-memory receiver. It takes 101 samples after ten warmups. The JSON baseline includes the C string terminator in its byte count. [The native benchmark](../benchmarks/main.swift) uses the former Decodable schema from commit `33efdcc`. It takes 11 whole-tree decode samples after one warmup and applies 1,001 alternating binary patches after 100 warmups. It checks the resulting Swift model value each time. JSON timings exclude the former tree reconciliation work.

The measurements exclude FFI call overhead, SwiftUI layout, compositing, and display latency. Incremental delivery and binary encoding both contribute to the difference. The benchmark cannot isolate the effect of either change alone. Initial transfers still scale with content. For the 10,000-row fixture the first packet was 1,158,939 bytes and Swift applied it in 23.7 ms.

## Mail search baseline

At [`3fa98be`](https://github.com/851-labs/foreign-views/commit/3fa98bed9df432e344e6c3f6effbaad05b8ec781), the [test harness](../packages/core/src/testing.ts) loaded the mock inbox with **Finish downloading messages** and dispatched each edit at the top of the list. The experiment removed only the search query from the list key.

| Search edit | Matches | Baseline outbound bytes | Experimental outbound bytes |
| --- | ---: | ---: | ---: |
| `wor` → `work` | 145 → 145 | 56,167 | 0 |
| `nin` → `nina` | 72 → 24 | 20,952 | 2,748 |

Both versions produced the same host content at the top. Starting at row index 64, the first edit reset the original range to 0 and preserved 64 in the experiment. These headless measurements cover outbound packets only.

## Relay

The benchmark also mounts the actual [Relay component](../apps/relay/src/App.tsx). These single headless samples include JavaScript work and packet generation. The default list keeps 64 rows in the initial window. At the 10K setting, Metal receives all 10,000 points regardless of the catalog’s visible range.

| Operation | React and encoding | Native model nodes | Sent bytes |
| --- | ---: | ---: | ---: |
| Initial mount, 1k | 5.880 ms | 509 | 2,147,958 |
| Scale to 10k | 4.928 ms | 509 | 160,145 |
| Sort by altitude, windowed | 2.225 ms | 509 | 18,626 |
| Sort by name, windowed | 2.406 ms | 509 | 18,634 |
| Restore catalog order | 0.549 ms | 509 | 16,271 |
| Jump to last page | 0.398 ms | 509 | 18,692 |
| Select last item | 0.333 ms | 509 | 1,030 |
| Mount all rows | 216.132 ms | 60,125 | 2,879,824 |
| Sort by altitude, full | 198.857 ms | 60,125 | 40,044 |
| Return to windowed rows | 17.638 ms | 509 | 88 |

The bridge reuses native IDs, but sorting a fully mounted catalog still asks React to reconcile all 10,000 rows. A brief pause when entering Burst or sorting the full catalog is expected. Switching back to windowed rows reduces the work.

### Measure a live app

1. Run `bun run start relay` for the standalone app. Set the fleet to 10K, leave search empty, and clear any filters.
2. Compare the windowed catalog with Burst. During playback, the default mode samples mounted rows every 500 ms. Burst samples up to 512 readings every 125 ms. [Direct text bindings](bindings.md) send only changed label values and colors. React still handles structural edits such as sorting. The header reports the current model node count, outbound commands per second, and decimal kB/s. It includes its own status label. It excludes WebKit internals and GPU draw calls.
3. Sort, scroll, select items, and drag the globe. The FPS indicator counts Metal draw submissions. The host processes camera drags natively. [Metal interaction](metal.md) describes how to avoid a JavaScript round trip for every pointer movement.
4. To inspect a development session instead, use `FOREIGN_VIEWS_INSPECT=1 bun run dev relay` and run `bun run start inspector` or `bun run inspect watch` in a second terminal. The [Inspector](inspector.md) measures JavaScript event collection and dispatch, including synchronous commits, separately from reported Metal FPS. `FOREIGN_VIEWS_TRACE=1 bun run dev relay` prints per-commit statistics. Development mode and logging add overhead.

`bridgeStats()` from `@foreign-views/core` returns cumulative counters and the current mounted node count. `bun run check` also draws offscreen Metal frames and checks PNG encoding. Those GPU measurements exclude readback and the cost of displaying a desktop app.

## Data

Relay uses [Natural Earth 1:110m land](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) under its [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/). The optional [map generator](../tools/starters/coast.ts) verifies the pinned GeoJSON digest and rasterizes the polygons. The compressed mask ships in [land.txt](../apps/relay/src/land.txt). The demo runs offline. Satellite names, orbits and readings are synthetic.
