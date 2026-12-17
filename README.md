<img src="docs/media/fold-rounded-256.png" width="96" height="96" alt="Foreign Views" />

# Foreign Views

Write native macOS apps in TypeScript using [AppKit](docs/appkit.md), React or Solid. Develop with Bun and ship with Bun or [system JavaScriptCore](docs/standalone.md). Both runtimes send binary updates to AppKit and SwiftUI on the main thread. Each window can mix native controls, a Metal surface and an isolated WebKit document.

[Quick start](https://foreign-views.lil.tech/) · [API reference](https://foreign-views.lil.tech/api) · [Example apps](https://foreign-views.lil.tech/apps) · [SDK notes](docs/sdk.md) · [AppKit](docs/appkit.md) · [Native window navigation](docs/navigation.md) · [Native modules](docs/modules.md) · [Swift services](docs/modules.md#call-a-swift-service) · [Embed in SwiftUI](docs/embedded.md) · [Architecture](docs/architecture.md) · [React and Solid comparison](docs/comparison.md) · [Inspect a running app](docs/inspector.md) · [Native implementation plan](docs/native-plan.md)

## Open a native window

Use macOS 26 or later, Xcode with Swift 6.2 and the macOS 26 SDK or newer, and Bun. The graphics demos require Metal. Tested on Apple silicon with Bun 1.4.5.

```sh
git clone https://github.com/851-labs/foreign-views.git
cd foreign-views
bun install --frozen-lockfile --ignore-scripts
bun run dev logbook
```

[Logbook](apps/logbook/src/App.ts) builds a native AppKit window in plain TypeScript. Find a log entry by typing **queue**, change the level and use the arrow keys to inspect matching records. The sample contains 100,000 rows. Try [the counter](docs/appkit.md#a-complete-counter) to build a first window of your own.

| Pure AppKit | AppKit with SwiftUI and Metal |
| --- | --- |
| ![Logbook with sample records and an AppKit text reader](docs/media/logbook-window.jpg) | ![Scope with a Metal knot, AppKit preset table and SwiftUI controls](docs/media/scope-window.jpg) |
| `bun run dev logbook` | `bun run dev scope` |

## Start your own project

From this checkout, choose a new directory. Use `--react` or `--solid` in place of `--appkit` for JSX.

```sh
bun run create-app ../MyCounter --appkit
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev
```

Edit the button in `src/App.ts` or `src/App.tsx`. The entry point and UI live in `src/`, with tests in `tests/` at the project root. Close the window, then run `bun run build` and `open dist/MyCounter.app`. The [starter](docs/sdk.md#start-an-independent-project) has its own local SDK workspaces, tests and build tools. It can move away from this checkout.

To package the same counter with system JavaScriptCore, run `bun run build --jsc` and `open dist/jsc/MyCounter.app`. Both versions use the same `src/main.ts`. See [runtime choices and limits](docs/standalone.md#choose-a-runtime) and [how unused native controls affect app size](docs/standalone.md#what-ships-in-the-app).

For a [reading tracker](docs/sdk.md#try-generated-swiftui-controls) with a native Stepper, Gauge and Toggle, start with `bun run create-app ../Reading --swiftui`. Add `--react` or `--solid` for JSX.

Run `bun run swiftui Toggle` to [discover calls that compile with your SDK](docs/modules.md#discover-swiftui-controls). Use `bun run swiftui --html > SwiftUI.html` for a searchable offline catalog with examples in all three renderers. Add `--emit` to generate a declaration for `src/native/module.json`. The [generator](docs/modules.md#generate-a-swiftui-initializer) maps TypeScript props, bindings, actions and slots to the Swift call.

Run `bun run appkit NSSlider` to [inspect writable properties](docs/modules.md#discover-appkit-controls). Use `bun run appkit --html > AppKit.html` to pick properties, adjust setter order and preview typed handlers offline. The page gives you a command to verify the selection with Swift.

## Add TypeScript to an existing SwiftUI app

Add the [Swift package](Package.swift) to your app and bundle a panel with `bun run embed Panel.ts Resources/Panel.js`. The Swift app keeps its own window and menus. The [integration guide](docs/embedded.md) covers all three renderers, supported APIs and a comparison with a Bun window.

```sh
bun run swatchbook
```

![Swatchbook with a Swift gradient and two TypeScript color editors](docs/media/swatchbook-window.jpg)

## Compare React and Solid

Run `bun run dev pulse` in one terminal and `bun run dev pulse-solid` in a second. The two windows use the same [score](apps/pulse/src/model.ts) and keep independent state.

![Pulse showing four colored tracks and a 16-step light sequencer](docs/media/pulse-window.jpg)

Click the first Coral pad. The count falls from 24 to 23. Start playback with Space, change the tempo, then pause. Edit the title in [React](apps/pulse/src/App.tsx) or [Solid](apps/pulse-solid/src/App.tsx) and save to see a live update. Pulse is a silent light sequencer.

Run `bun run bench:compare` for a repeatable comparison. In the [sample runs](docs/comparison.md), a single pad toggle checked 108 host nodes in React and 4 in Solid. Both sent a 76-byte patch. React took less time to shift the entire pattern. These measurements cover JavaScript through binary encoding and exclude native layout and display.

The [live window comparison](docs/window-benchmarks.md#sustained-interaction-on-both-runtimes) includes a handwritten SwiftUI version. In five rounds on an M4 Max, a typical pad showed motion after about 16 ms in SwiftUI and 33–34 ms in the TypeScript versions. The captures showed all 1,200 expected playback steps.

## Try the apps

| App | Build and open | Things to try |
| --- | --- | --- |
| [Scope](apps/scope/README.md) | `bun run scope` | Rotate a [Metal knot](docs/hybrid.md), choose an AppKit preset, play or pause with SwiftUI controls and save a PNG. |
| [Swatchbook](apps/swatchbook/README.md) | `bun run swatchbook` | Keep the same Swift gradient while switching two embedded color editors between TypeScript, React and Solid. Press ⇧⌘C to copy the SwiftUI code. |
| [Folio](apps/folio/README.md) | `bun run folio` | Search a [PDF](docs/folio.md) with ⌘F, bookmark a page with ⌘D and save a copy of the illustrated guide with ⇧⌘S. |
| [Tidepool](apps/tidepool/README.md) | `bun run tidepool` | Drag across a [Swift Chart](docs/modules.md#records-and-arrays), switch fictional harbors with ⌘1–3 and jump to a tide with ⌥⌘1–4. |
| [Logbook](apps/logbook/README.md) | `bun run logbook` | Search 100,000 entries, open a log with ⌘O or browse [one million rows](docs/appkit.md#paging-on-demand) with ⇧⌘M. |
| [Pulse React](apps/pulse/README.md) | `bun run pulse` | Mute a track, jump to another step, shift the score or reset with ⇧⌘R. |
| [Pulse Solid](apps/pulse-solid/README.md) | `bun run pulse-solid` | Shift the pattern, edit a pad and [compare the same edits in React](docs/pulse.md). |
| [Mail Demo](apps/mail/README.md) | `bun run mail` | Switch the [message list](docs/mail-table.md) from SwiftUI to AppKit, search, archive, undo or save a draft. |
| [Siri Demo](apps/siri/README.md) | `bun run siri` | Search history, switch between List and Grid, start a conversation or ask for directions. |
| [Lumen](apps/lumen/README.md) | `bun run lumen` | Pause with Space, drag the Metal artwork, edit its WebKit curve and export a PNG with ⇧⌘S. |
| [Relay](apps/relay/README.md) | `bun run relay` | Rotate the globe, sort the synthetic catalog or enable **10K** and **Burst** to mount every matching row. |
| [Waveform](apps/waveform/README.md) | `bun run waveform` | Toggle harmonics or change the number of cycles to redraw the SVG chart. |
| [Inspector](apps/inspector/README.md) | `bun run inspector` | Connect to a development window, expand a view, inspect a property and follow its changes. |

Mail and Siri are offline UI studies with mock data. They never access your accounts, send messages, record audio, contact an AI service or change the calendar. Lumen, Relay and Waveform use WebKit for individual graphics. The surrounding controls are native.

| Mail Demo | Siri Demo |
| --- | --- |
| ![Mail Demo with Robin Miller’s sample message selected in the SwiftUI inbox and open in the reading pane](apps/mail/screenshots/inbox.png) | ![Siri Demo with conversation history, a travel card and an input field](docs/media/siri-window.jpg) |

| Lumen | Relay |
| --- | --- |
| ![Lumen with Metal artwork, a flow curve and native controls](docs/media/lumen-window.jpg) | ![Relay with an orbiting satellite and live telemetry](docs/media/relay-window.jpg) |

## How the packages fit together

The SDK has seven workspaces under [`packages/`](packages). Apps import the six TypeScript packages by their scoped names. The private [`@foreign-views/native`](packages/native) workspace builds and tests the Swift runtime. Swift apps add the [public package at the repository root](Package.swift) through SwiftPM.

- [`@foreign-views/core`](packages/core) owns the mounted tree, [direct property bindings](docs/bindings.md), scheduling, packet encoder and native bridge. It has no React or Solid dependency.
- [`@foreign-views/appkit`](packages/appkit) exposes AppKit controls, tables and windows directly to TypeScript. See [the counter and Logbook](docs/appkit.md).
- [`@foreign-views/swiftui`](packages/swiftui) and [`@foreign-views/metal`](packages/metal) add typed SwiftUI and Metal views to [mixed windows](docs/hybrid.md).
- [`@foreign-views/react`](packages/react) uses the React reconciler. See the [React counter](docs/sdk.md#react-counter).
- [`@foreign-views/solid`](packages/solid) compiles JSX to Solid's universal renderer and tracks individual property reads. See the [Solid counter](docs/sdk.md#solid-counter).
- [ForeignViewsEmbedded](docs/embedded.md) mounts a local TypeScript panel inside an existing SwiftUI scene. Try [Swatchbook](apps/swatchbook/src/Editor.swift).
- [ForeignViewsNative](packages/native/src/ForeignViewsNative) creates the AppKit window and renders SwiftUI views. SwiftUI interpolates animations and [Metal handles local interactions](docs/metal.md) without sending every frame through JavaScript.

A Bun process hosts one window. A SwiftUI app can embed several independent panels. To ship an Apple API the SDK does not expose, [build an app-owned native module](docs/modules.md) and reuse it from TypeScript, React and Solid.

## Develop and inspect

Run `bun run dev pulse --inspect-sources` and open `bun run inspector` in another terminal. Select the slider in the hierarchy, then drag the tempo in Pulse. The inspector shows which properties changed and how many bytes crossed the bridge. Try `bun run inspect hit 150 170` to locate a pad, then click it in Pulse and run `bun run inspect explain` to see the resulting changes.

![The native inspector shows a MetalView in Lumen, event timings and the last changed properties](docs/media/inspector-window.jpg)

Inspection is local, opt-in and read-only by default. Use `--inspect` to omit source locations. Labels and actions require [separate flags](docs/inspector.md). Standalone apps disable the inspection endpoint.

Plain TypeScript edits replace the contents of the same AppKit window. Compatible React and Solid edits keep the native window and component state. [Versioned state keys](docs/session.md) can keep specific values across a development remount. Closing the process discards them. Restart after changing window options, the SDK itself or Swift sources.

Run `bun run describe Button` for accepted props, callbacks and a JSX example. Add `--json` for the [machine-readable reference](docs/sdk.md#look-up-a-component). Use `bun run docs:dev` for the [docs site](docs/README.md) or `bun run docs:export` for a searchable, self-contained `.build/Foreign-Views-Docs.html`. See the [performance guide](docs/performance.md) for measurement scope and workload details.

## Verify and package

TypeScript packages and demo apps keep their implementation in `src/` and tests in `tests/`. From the repository root, run `bun test ./packages/core/tests` for [core behavior](packages/core/tests) or `bun test ./apps/pulse/tests` for the [Pulse score and React–Solid parity checks](apps/pulse/tests).

The Swift workspace uses [`src/`](packages/native/src) and [`Tests/`](packages/native/Tests). Run `bun tools/scenes.ts` to prepare its fixtures, then `bun run test:native` from the repository root. Apps with custom native modules keep them in [`src/native/`](apps/scope/src/native).

[React](packages/react/src/testing.ts) and [Solid](packages/solid/src/testing.ts) use the same [core utilities](packages/core/src/testing.ts) to [test views without a window](docs/sdk.md#test-a-view-without-a-window).

### Verify without taking focus

The `check:*` scripts use **offscreen windows by default**. The app runs its own event loop and keeps a real AppKit responder chain. A test can edit a field, press a button, resize the window and close it while you work in another app. `bun run check:loop` fails if the offscreen application activates or the window becomes key. For renderer tests that need no AppKit at all, use `bun run test`.

To run a development host offscreen yourself, use `FOREIGN_VIEWS_OFFSCREEN=1 bun run dev pulse` and stop it with Control-C. This also works when invoking a freshly built executable directly. Launch Services and Finder are outside this mode. Custom native code must keep its own windows, sheets and activation calls out of the test path.

Run `bun run snapshot lumen` for a [hidden PNG preview](docs/sdk.md#window-snapshots) with native controls, Metal and WebKit. The preview contains the window content. The title bar, shadows and system glass can differ from an on-screen capture.

The launch, Pulse, embedded and Mail window benchmarks require a real display. They stop before opening windows unless you opt in. For example, in a dedicated Mac session run `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:launch --smoke`. The same opt-in enables normal activation and presentation checks for `check:*`. An explicit `FOREIGN_VIEWS_OFFSCREEN=1` always takes priority.

| Command | What it does |
| --- | --- |
| `bun run test` | Run Bun tests for packages, apps and tools, including cross-renderer checks. |
| `bun run check` | Check the schema and TypeScript, enforce package coverage, draw offscreen Metal frames and check bundle size. |
| `bun run check:coverage` | Run Bun and Swift tests locally and require 100% line coverage in package TypeScript sources and native Swift sources. Use `--ts` for the Bun suite alone. |
| `bun run check:appkit-refresh` | Edit TypeScript and Metal in real windows, reject a bad build and verify handler replacement and cleanup. |
| `bun run check:refresh` and `bun run check:solid-refresh` | Edit temporary projects in real windows and verify recovery and state restoration. |
| `bun run check:loop` | Verify launch, focus, button actions and [Quit](docs/architecture.md#what-happens-on-quit) under both runtimes, including a blocked Bun worker. |
| `bun run check:native` | Launch both hosting configurations and verify a native Metal clock and the Logbook table. |
| `bun run check:modules` | Compile local Swift modules and test named content, two-way bindings, commands and callbacks from TypeScript, React and Solid. |
| `bun run check:pickers` | Edit [date and color pickers](docs/modules.md#bind-dates-and-colors) in both AppKit and SwiftUI with plain TypeScript, React and Solid. |
| `bun run check:controls` | Exercise [generated AppKit controls](docs/modules.md#generate-an-appkit-control), real target-action and delayed worker corrections. |
| `bun run check:appkit` | Exercise the offline AppKit catalog, check each sample and run four exported controls in a relocated app. |
| `bun run check:initializers` | Verify [SwiftUI declarations](docs/modules.md#generate-a-swiftui-initializer), availability, native actions and two-way updates in all three renderers. |
| `bun run check:swiftpm` | Link [local Swift libraries](docs/modules.md#reuse-a-local-swift-package), change code and resources, recover from build failure and verify the moved app. |
| `bun run check:swiftui` | Check the local SDK, exercise the generated examples, then verify the offline catalog in WebKit. |
| `bun run check:projects` | Generate, relocate, edit, test, sign and launch the three counter projects outside the checkout. |
| `bun run check:swiftui-projects` | Repeat with the reading tracker, regenerating and checking the linked controls. |
| `bun run check:swift-consumer` | Test a separate Swift host from local sources, including a ZIP. In a Git checkout, add `--github` to test the same commit from the public repository. |
| `bun run check:embedded` | Relocate a Swift-owned app, exercise both TypeScript panels with all three renderers and type-check its exported gradient. |
| `bun run check:folio` | Navigate a PDF, search from AppKit, verify native highlights and check thumbnail updates. |
| `bun run check:mail` | Exercise Mail’s native controls and hot-reload a toolbar and sidebar around the AppKit list in all three renderers. |
| `bun run check:docs` | Check links, type-check the offline examples and launch them in real windows. |
| `bun run check:inspector` | Exercise both Pulse workers, check idle scheduling and verify cleanup. |
| `bun run check:size` and `bun run check:size:all` | Check [signed bundle budgets](docs/standalone.md#catch-regressions) locally. The first command checks two label apps. The second runs the selection and size tests, then checks all 24 releases. |
| `bun run bench:size` | Measure [label and Mail bundles](docs/standalone.md#what-ships-in-the-app) alongside handwritten Swift references. |
| `bun run bench:desktop` | Compare [seven Pulse releases](docs/desktop-benchmarks.md) across SwiftUI, Foreign Views, Electron and Tauri. Check the [toolchain requirements](benchmarks/desktop/README.md) first. |
| `bun run bench:static` and `bun run check:static` | Compare [static JSX](docs/static-jsx.md) in production, then test live edits in four windows. |
| `bun run bench:pulse` and `bun run bench:pulse:frames` | Drive [matching Pulse windows](docs/window-benchmarks.md#pulse) in handwritten SwiftUI, React and Solid. Include both runtimes with `--jsc`. |
| `bun run bench:launch` | Compare [six matching release windows](docs/window-benchmarks.md), their glyphs and their memory use. Add `--jsc` for four more windows. Use `--smoke` for a quick check. |
| `bun run bench:embedded` | Compare the [same control](docs/embedded.md#compare-the-hosts) in two release apps. Use `bench:embedded:frames` for the first visible change in each app’s own window. |
| `bun run bench:paging` | Compare the native table’s full snapshot with on-demand reads at 100,000 and 1,000,000 rows. |
| `bun run bench:edits` | Measure [keyed table updates](docs/appkit.md#edit-by-key) at 100 to 100,000 rows. |
| `bun run bench:mail` | Compare [Mail’s table](docs/mail-table.md) under AppKit and SwiftUI parents with a real Bun worker. |
| `bun run bench:mail:frames` | [Measure visible changes](docs/mail-performance.md) by sampling the benchmark’s own window on an active display. |
| `bun run bench:recycling` | Replay the same mock inbox in AppKit with [view reuse on and off](docs/recycling.md). |
| `bun run bench` | Measure the binary bridge, compare the earlier JSON path and exercise Relay. |
| `bun run snapshot mail` | Save an offscreen PNG of Mail in `.build/snapshots/`. |
| `bun run build:all` | Build all thirteen standalone apps in the checkout. |
| `bun run check:jsc` | Build and launch the nine [JavaScriptCore apps](docs/standalone.md), including both versions of Pulse. |
| `bun run check:bundles` | Rebuild, stage clean copies, verify signatures and licenses, then launch each app outside the repo. |

Twelve apps include Bun, their dependencies and the Swift library. Swatchbook uses a Swift executable and local scripts with JavaScriptCore. All thirteen include the Foreign Views license and use local ad hoc signatures. Distribution with Developer ID and notarization is a separate step.

## License

Foreign Views is available under the [MIT License](LICENSE).
