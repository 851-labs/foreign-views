# One Pulse app, seven macOS builds

Pulse is an offline light sequencer. Its 826 × 446 pt window has four tracks, 16 steps, 24 initially active pads, mute, playback, tempo, cursor, shift, clear and reset. The SwiftUI and Foreign Views versions use native controls. Tauri and Electron share the exact same [HTML, CSS and JavaScript](web). Each app ships the same ICNS and license.

## Reproduce

Use an Apple silicon Mac with macOS 26 or later, the Swift 6.2 or newer macOS toolchain, Bun and a Rust toolchain supported by the locked Tauri dependencies. Start from a clean SDK checkout. The benchmark uses the [Electron 40.10.2 arm64 distribution](https://github.com/electron/electron/releases/tag/v40.10.2). If that version is in the standard Electron download cache, skip the export below. Otherwise set the path to the original ZIP. The runner checks its pinned SHA-256 before extraction.

```sh
bun install --frozen-lockfile --ignore-scripts
export FV_ELECTRON_ZIP="/path/to/electron-v40.10.2-darwin-arm64.zip"
bun run bench desktop --smoke
bun run bench desktop
```

The smoke run is optional. It signs, verifies and tests all seven variants before and after an edit, checks a ZIP round trip and reports no ranking. The full run repeats qualification, then measures seven rounds. Keep the Mac connected to power, leave it free of other builds and keep the revision fixed. Both commands force offscreen verification. Cargo fetches locked sources into a temporary directory during preparation. Reserve several GiB for temporary products. The runner removes its scratch directory when it finishes.

See `.build/bench/desktop.json` for the environment, source revision, warm-up, 49 paired trials, medians and ranges. The shorter command writes `desktop-smoke.json`. An incomplete run leaves a separate `.partial` diagnostic. Check `finished` and `git.commit` before using a report.

## Inspect and share

[See the published sample](../../docs/desktop-benchmarks.md) or re-create the charts from the [recorded trials](results/m4-max.json) without building the apps.

```sh
bun benchmarks/desktop/report.ts benchmarks/desktop/results/m4-max.json
```

For your own finished run, use `bun benchmarks/desktop/report.ts`. The optional arguments are an input JSON file followed by a destination directory. The script recalculates each summary and rejects incomplete or inconsistent data. Swift renders three PNGs on macOS. Use `pulse-portrait.png` for a narrow screen. It combines the [Foreign Views window](../../docs/media/pulse-window.jpg) with all seven size results. The two landscape images cover signed and zipped sizes and time to build and sign. The destination defaults to `.build/bench/report/` and includes 49 trial pairs, the original report, summaries, image descriptions and two draft posts. Check the draft text and link against your own run before sharing.

## What counts

- **Signed app** sums regular file lengths inside the original ad hoc signed `Pulse.app`. Symlinks are skipped. System frameworks already on the Mac are excluded. All bundled runtimes, helper apps, locales, licenses and icons count.
- **ZIP** uses `ditto -c -k --keepParent --norsrc --noextattr` on that app. This is one common distribution format. No notarization, installer, delta updates or network transfer.
- **Clean release** starts with prepared dependencies and icon, no app, no target-specific build outputs and an empty native host cache. It includes compiling or copying, bundling, stripping where applicable, signing and a signature check. The compiler toolchains, module caches and OS file cache can be warm.
- **Edited release** changes one subtitle from `Light sequencer` to `Step sequencer v2`. Recreate and sign the app in the same project with that clean build’s cache. Neither interval includes the file edit, archive compression, app launch or interaction tests. This measures producing another signed artifact. Use the development server to study hot reload.
- The [study](study.ts) rotates the starting target once per round so each variant appears in every position. The first complete pass is excluded. The checks reject a missing sample, changed revision or different initial Foreign Views node counts or packet lengths.

| Variant | Clean work | Reused after the edit |
| --- | --- | --- |
| [SwiftUI](swift/build.ts) | `swiftc -O -whole-module-optimization` compiles the [same view](../pulse/Reference.swift) without the observer library | Compiler caches only. This direct build recompiles the Swift sources. |
| [Foreign Views](../../tools/cli/release/release.ts), [React](../../apps/pulse/src) or [Solid](../../apps/pulse-solid/src) | Bundle the production entry. SwiftPM builds the selected native host in a separate cache for each of the four variants. Bun packages its runtime. JSC uses system JavaScriptCore. | SwiftPM checks the existing host. The TypeScript entry is bundled again. |
| [Tauri](tauri/build.ts) | `cargo build --release --frozen` compiles the embedded assets and locked dependencies. The release profile strips symbols. Uses system WebKit. | Cargo’s target directory, including compiled dependencies. The HTML change is re-embedded. |
| [Electron](electron/build.ts) | Copy prebuilt Electron, package the same web files, rename and sign all helpers and the application | The same unpacked distribution. All app files and signatures are recreated. |

Each adapter checks signatures during its build. The flags vary by adapter. All apps also receive the same strict deep verification outside the timed intervals.

The clean column measures these build pipelines, which do different amounts of work. For example, Electron ships precompiled Chromium. Tauri compiles Rust dependencies. The results apply to these configurations and this workload.

## Correctness checks

[Renderer parity tests](../../apps/pulse/tests/parity.test.ts) compare state, events and native packets using virtual time. A [separate Swift control test](swift/Controls.swift) drives local accessibility actions and keyboard shortcuts. [Web checks](verify-web.js) exercise the actual packaged pages and drive their timer callbacks deterministically. The [runner](build.ts) verifies signatures, resources and the edited subtitle, launches each signed app offscreen and checks the native tree size for both renderers and runtimes. Electron uses a detached renderer. Tauri uses a hidden window.

These results cannot establish time to first pixel, idle memory, input delay or scrolling performance. See the separate [dedicated-display measurements](../../docs/window-benchmarks.md) for SwiftUI and Foreign Views.
