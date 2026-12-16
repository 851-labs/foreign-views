# What the bridge costs

Run `bun run bench` in the checkout. The command uses production React and an optimized Swift decoder, writes its data to `.build/bench/results.json` and opens no windows. These are local measurements from an Apple M4 Max, macOS 27.2.1, Bun 1.4.5 and Swift 6.4.4. Treat them as examples, since thermal state, other processes and versions affect timings.

## Changing one label

Each row contains a horizontal stack, two labels and a switch. There is one enclosing vertical stack. The final switch changes its row’s four-byte text from `95.6` to `95.7` and back. The input control already has its new native value.

| Rows | Old JSON bytes | Old JSON decode | New patch bytes | React + encode, median | React + encode, p95 | Swift patch, median |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 374 | 0.029 ms | 23 | 0.010 ms | 0.051 ms | 0.875 µs |
| 100 | 31,762 | 1.78 ms | 23 | 0.017 ms | 0.033 ms | 0.917 µs |
| 1,000 | 322,012 | 16.27 ms | 23 | 0.056 ms | 0.069 ms | 0.833 µs |
| 5,000 | 1,632,012 | 80.34 ms | 23 | 0.185 ms | 0.211 ms | 0.792 µs |
| 10,000 | 3,269,512 | 160.96 ms | 23 | 0.376 ms | 0.660 ms | 0.833 µs |

[The JS benchmark](../benchmarks/run.tsx) measures a synchronous React event through packet creation, with an in-memory receiver. It takes 101 samples after ten warmups. The JSON baseline includes the C string terminator in its byte count. [The native benchmark](../benchmarks/main.swift) uses the former Decodable schema from commit `33efdcc`, takes 11 whole-tree decode samples after one warmup, and applies 1,001 alternating binary patches after 100 warmups. It checks the resulting Swift model value each time. JSON timings exclude the former tree reconciliation work.

These are isolated measurements. They exclude FFI call overhead, SwiftUI layout, compositing, and display latency. The difference combines two changes, incremental delivery and binary encoding. The table cannot attribute the gain to binary encoding alone. Initial transfers still scale with content. For the 10,000-row fixture the first packet was 1,158,939 bytes and Swift applied it in 21.6 ms.

## Relay

The benchmark also mounts the actual [Relay component](../apps/relay/App.tsx). These are single headless samples including JS work and packet generation. The default list keeps 64 rows in the initial window. All 10,000 points still go to Metal.

| Operation | React and encoding | Native model nodes | Sent bytes |
| --- | ---: | ---: | ---: |
| Initial 1K scene, including land mask | 5.8 ms | 499 | 2,147,070 |
| Scale to 10K | 4.1 ms | 499 | 160,136 |
| Sort 10K by altitude, windowed | 2.6 ms | 499 | 18,626 |
| Jump to last page | 0.36 ms | 499 | 18,692 |
| Select the last item | 0.26 ms | 499 | 1,030 |
| Mount all rows for Burst | 212.9 ms | 60,115 | 2,879,824 |
| Sort by altitude with all rows mounted | 151.5 ms | 60,115 | 40,044 |
| Return to the windowed list | 19.5 ms | 499 | 88 |

The expensive full sort is useful for exposing React’s keyed reorder cost. The wire reuses native IDs, but JS still has to reconcile 10,000 row components. A brief hitch when entering Burst or sorting a fully mounted catalog is expected. Windowing gives the largest improvement for those operations.

### Measure the live app

1. Run `bun run relay` for the release build. Set the fleet to 10K and leave the search empty.
2. Compare the windowed catalog with Burst. In Burst the feed schedules up to 4,096 samples per second. Only changed readings and other UI edits emit commands. The header shows the actual model node count, outbound commands per second and decimal kB/s. It includes its own status label. It excludes WebKit internals and GPU draw calls.
3. Sort, scroll to either end and select an item. The FPS indicator counts native Metal draw submissions. One steady sample with all 60,115 nodes mounted showed 3,848 commands/s, 64.0 kB/s and 50 FPS. An observed jump across the whole catalog showed 45 FPS. These snapshots vary with system load.
4. Run `GLASSWAVE_TRACE=1 bun run dev relay` for individual commit statistics. Logging and development React add overhead. `bridgeStats()` returns cumulative counters for in-app diagnostics.

`bun run check` also draws four Lumen frames and two Relay frames into offscreen Metal textures. It validates command completion and PNG encoding. It prints GPU times for the render passes with readback excluded. Desktop frame rate additionally depends on the event pump, drawing the UI, WebKit and the display.

## Data

Relay uses [Natural Earth 1:110m land](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) under its [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/). The optional [map generator](../tools/coast.ts) verifies the pinned GeoJSON digest and rasterizes the polygons. The compressed mask ships in [land.txt](../apps/relay/land.txt). The demo runs offline. Satellite names, orbits and readings are synthetic.
