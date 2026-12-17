# Benchmarks

After [setup](../README.md#open-a-native-window), run `bun run bench [name] [options]` from the checkout root. Use `bun run bench --list` to see every suite or `bun run bench pulse --help` to check one command. Both work without a display or a build.

## Offscreen measurements

| Command | Measurement | Report in `.build/bench/` |
| --- | --- | --- |
| `bun run bench` | [React encoding, Swift model updates and Relay lists](../docs/performance.md) | `results.json` |
| `bun run bench compare` | [React and Solid Pulse updates through packet encoding](../docs/comparison.md) | `comparison.json` |
| `bun run bench static` | Pulse with and without [static templates](static/compile.ts) | `static.json` |
| `bun run bench paging` | Logbook snapshots and paged reads | `paging.json` |
| `bun run bench edits` | Single-row changes in three Logbook table sizes | `edits.json` |
| `bun run bench recycling` | [Mail lists with and without AppKit view reuse](../docs/mail-table.md) | `recycling.json` |
| `bun run bench size` | [Signed TinyWindow and Mail bundles](../docs/standalone.md) | `sizes.json` |
| `bun run bench desktop` | [Seven Pulse builds, signed and zipped sizes, clean and edited build times](desktop/README.md) | `desktop.json` |

Save reports before repeating a run. For `desktop`, check the [toolchain and pinned dependencies](desktop/README.md#reproduce) first. Use `--smoke` to verify all seven builds without ranking them.

## Dedicated display measurements

These commands take focus and can capture their own windows. Run them only in a dedicated macOS session. The runners require `FOREIGN_VIEWS_VISIBLE_TESTS=1` and refuse to run with `FOREIGN_VIEWS_OFFSCREEN=1`.

```sh
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --jsc --frames --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail --frames --rounds=1
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench embedded --frames --rounds=1
```

Use these short runs to check the setup. For comparisons, remove `--smoke` and use the default round counts. Keep frame sampling separate from uncaptured measurements.

- [Launch and Pulse](../docs/window-benchmarks.md) accept `--jsc` to add JavaScriptCore builds. Pulse uses `--frames` to sample visible changes during edits and playback.
- [Mail](../docs/mail-performance.md) compares SwiftUI and AppKit lists over six rounds by default. Add `--frames` to observe selection highlights.
- [Embedded](../docs/embedded.md) compares a Bun window with a Swift-hosted panel over eight rounds. Add `--frames` to sample color changes or `--settled` to wait one second before input. It prints JSON to standard output.

Launch, Pulse and Mail save reports in `.build/bench/`. Mail and Embedded accept `--rounds=N` for 1 to 100 rounds.
