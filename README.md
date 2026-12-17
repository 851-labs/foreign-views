<img src="docs/media/fold-rounded-256.png" width="96" height="96" alt="Foreign Views" />

# Foreign Views

Write native macOS apps in TypeScript using [AppKit](https://foreign-views.lil.tech/appkit), [React](https://foreign-views.lil.tech/react) or [Solid](https://foreign-views.lil.tech/solid). Develop with Bun and ship with Bun or [system JavaScriptCore](docs/standalone.md). Both runtimes send binary updates to AppKit and SwiftUI on the main thread. Each window can mix native controls, a Metal surface and an isolated WebKit document.

[Your first app](https://foreign-views.lil.tech/) · [Reference](https://foreign-views.lil.tech/api) · [Examples](https://foreign-views.lil.tech/apps)

## Your first app

Create a counter, change the button label while the window is open and test the result. To try an existing app, [set up the SDK](#set-up-the-sdk) and skip to [the demo commands](#try-the-apps).

### Set up the SDK

Use macOS 26 or later, Xcode with Swift 6.2 and the macOS 26 SDK or newer, and Bun. The graphics demos require Metal. Tested on Apple silicon with Bun 1.4.5.

```sh
git clone https://github.com/851-labs/foreign-views.git
cd foreign-views
bun install --frozen-lockfile --ignore-scripts
```

### Create a counter

Run these commands from `foreign-views/`. Make sure `../MyCounter` does not exist yet. The starter uses plain TypeScript with AppKit. For JSX, replace `--appkit` with [`--react`](https://foreign-views.lil.tech/#starter-react) or [`--solid`](https://foreign-views.lil.tech/#starter-solid).

```sh
bun run create-app ../MyCounter --appkit
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev
```

The first run compiles the Swift host. In **MyCounter**, click **Add one** twice. The count should read **2**.

1. In `src/App.ts` (or `src/App.tsx` for JSX), change **Add one** to **Increment** and save. The label changes and the count stays at **2**.
2. Replace both occurrences of **Add one** in `tests/App.test.ts`. The test finds the button by its label.
3. Press Control-C in Terminal to stop the app. In `MyCounter/`, run `bun run check` again. Expect one passing test.

Build the app, verify the signature and open the new window.

```sh
bun run build &&
  codesign --verify --deep --verbose=2 dist/MyCounter.app &&
  open dist/MyCounter.app
```

Look for `valid on disk` in Terminal and **0** above **Increment** in the new window. This [signature is for local use](https://foreign-views.lil.tech/shipping). The [generated project](docs/sdk.md#start-an-independent-project) includes the SDK source and build tools in `vendor/foreign-views`, so you can move it independently.

To package the same counter with system JavaScriptCore, run `bun run build --jsc` and `open dist/jsc/MyCounter.app`. Both versions use the same `src/main.ts`. See [runtime choices and limits](docs/standalone.md#choose-a-runtime) and [how unused native controls affect app size](docs/standalone.md#what-ships-in-the-app).

## Explore native controls

Run these commands from the original `foreign-views/` checkout.

For a [reading tracker](docs/sdk.md#try-generated-swiftui-controls) with a native Stepper, Gauge and Toggle, start with `bun run create-app ../Reading --swiftui`. Add `--react` or `--solid` for JSX.

Run `bun run swiftui Toggle` to [discover calls that compile with your SDK](docs/modules.md#discover-swiftui-controls). Use `bun run swiftui --html > SwiftUI.html` for a searchable offline catalog with examples in all three renderers. Add `--emit` to generate a declaration for `src/native/module.json`. The [generator](docs/modules.md#generate-a-swiftui-initializer) maps TypeScript props, bindings, actions and slots to the Swift call.

Run `bun run appkit NSSlider` to [inspect writable properties](docs/modules.md#discover-appkit-controls). Use `bun run appkit --html > AppKit.html` to pick properties, adjust setter order and preview typed handlers offline. The page gives you a command to verify the selection with Swift.

## Add TypeScript to an existing SwiftUI app

Add the [Swift package](Package.swift) to your app and bundle a panel with `bun run embed Panel.ts Resources/Panel.js`. The Swift app keeps its own window and menus. The [integration guide](docs/embedded.md) covers all three renderers, supported APIs and a comparison with a Bun window.

```sh
bun run start swatchbook
```

![Swatchbook with a Swift gradient and two TypeScript color editors](docs/media/swatchbook-window.jpg)

## Compare React and Solid

Run `bun run dev pulse` in one terminal and `bun run dev pulse-solid` in a second. The two windows use the same [score](apps/pulse/src/model.ts) and keep independent state.

![Pulse showing four colored tracks and a 16-step light sequencer](docs/media/pulse-window.jpg)

Click the first Coral pad. The count falls from 24 to 23. Start playback with Space, change the tempo, then pause. Edit the title in [React](apps/pulse/src/App.tsx) or [Solid](apps/pulse-solid/src/App.tsx) and save to see a live update. Pulse is a silent light sequencer.

Run `bun run bench compare` for a repeatable comparison. In the [sample runs](docs/comparison.md), a single pad toggle checked 108 host nodes in React and 4 in Solid. Both sent a 76-byte patch. React took less time to shift the entire pattern. These measurements cover JavaScript through binary encoding and exclude native layout and display.

The [live window comparison](docs/window-benchmarks.md#sustained-interaction-on-both-runtimes) includes a handwritten SwiftUI version. In five rounds on an M4 Max, a typical pad showed motion after about 16 ms in SwiftUI and 33–34 ms in the TypeScript versions. The captures showed all 1,200 expected playback steps.

## Try the apps

Run these commands from the `foreign-views/` checkout. `bun run start logbook` opens [Logbook](apps/logbook/src/App.ts), a native AppKit window built in plain TypeScript. Find a log entry by typing **queue**, change the level and use the arrow keys to inspect matching records. The sample contains 100,000 rows.

Use `bun run` to list scripts and `bun run start --list` to see all 13 demos. `bun run start` opens Pulse React by default. To see your edits as you save, run `bun run dev logbook` and change a column heading in [src/App.ts](apps/logbook/src/App.ts).

Build Logbook without opening it with `bun run build logbook`, check TypeScript coverage with `bun run check coverage --ts` or serve the [docs](docs/README.md) locally with `bun run docs dev`.

| Pure AppKit | AppKit with SwiftUI and Metal |
| --- | --- |
| ![Logbook with sample records and an AppKit text reader](docs/media/logbook-window.jpg) | ![Scope with a Metal knot, AppKit preset table and SwiftUI controls](docs/media/scope-window.jpg) |
| `bun run dev logbook` | `bun run dev scope` |

Each app name links to a short walkthrough and its source files.

| App | Build and open | Watch edits | Try this |
| --- | --- | --- | --- |
| [Logbook](apps/logbook/README.md) | `bun run start logbook` | `bun run dev logbook` | Browse [one million rows](docs/appkit.md#paging-on-demand) with ⇧⌘M. |
| [Scope](apps/scope/README.md) | `bun run start scope` | `bun run dev scope` | Rotate a [Metal knot](docs/hybrid.md) and save a PNG. |
| [Tidepool](apps/tidepool/README.md) | `bun run start tidepool` | `bun run dev tidepool` | Drag across a [Swift Chart](docs/modules.md#records-and-arrays) or switch harbors with ⌘1–3. |
| [Folio](apps/folio/README.md) | `bun run start folio` | `bun run dev folio` | Search a [PDF](docs/folio.md) with ⌘F and bookmark a page with ⌘D. |
| [Swatchbook](apps/swatchbook/README.md) | `bun run start swatchbook` | Rerun after edits | Switch panel renderers, then press ⇧⌘C to copy SwiftUI code. |
| [Pulse React](apps/pulse/README.md) | `bun run start pulse` | `bun run dev pulse` | Mute a track or reset the score with ⇧⌘R. |
| [Pulse Solid](apps/pulse-solid/README.md) | `bun run start pulse-solid` | `bun run dev pulse-solid` | Shift the pattern and [compare edits in React](docs/pulse.md). |
| [Lumen](apps/lumen/README.md) | `bun run start lumen` | `bun run dev lumen` | Pause with Space and edit the ribbons with the flow curve. |
| [Relay](apps/relay/README.md) | `bun run start relay` | `bun run dev relay` | Rotate the globe and sort 10,000 satellites. |
| [Waveform](apps/waveform/README.md) | `bun run start waveform` | `bun run dev waveform` | Toggle harmonics to redraw the SVG chart. |
| [Inspector](apps/inspector/README.md) | `bun run start inspector` | `bun run dev inspector` | [Trace an input](#develop-and-inspect) through a development window. |
| [Mail Demo](apps/mail/README.md) | `bun run start mail` | `bun run dev mail` | Switch the [message list](docs/mail-table.md) between SwiftUI and AppKit. |
| [Siri Demo](apps/siri/README.md) | `bun run start siri` | `bun run dev siri` | Search conversations, switch views or ask for directions. |

Mail and Siri are offline UI studies with mock data. They never access your accounts, send messages, record audio, contact an AI service or change the calendar. Lumen, Relay and Waveform use WebKit for individual graphics. The surrounding controls are native.

| Mail Demo | Siri Demo |
| --- | --- |
| ![Mail Demo with Robin Miller’s sample message selected in the SwiftUI inbox and open in the reading pane](apps/mail/screenshots/inbox.png) | ![Siri Demo with conversation history, a travel card and an input field](docs/media/siri-window.jpg) |

| Lumen | Relay |
| --- | --- |
| ![Lumen with Metal artwork, a flow curve and native controls](docs/media/lumen-window.jpg) | ![Relay with an orbiting satellite and live telemetry](docs/media/relay-window.jpg) |

To add a TypeScript demo to this checkout, follow [Logbook’s layout](apps/logbook) with `src/main.ts`, `src/App.ts` or `src/App.tsx`, and `tests/`. Register its name in [targets.ts](tools/cli/targets.ts), add an [icon](tools/cli/release/Icons.swift) and a [gallery entry](docs/src/apps-data.ts), then record its [signed size](docs/standalone.md#catch-regressions).

## How the packages fit together

Import a view from its native toolkit. For JSX, add `/react` or `/solid` to the package name. A React window can use all three toolkits together.

```tsx
import { SplitPane, SplitView } from "@foreign-views/appkit/react";
import { MetalView } from "@foreign-views/metal/react";
import { Text, VStack } from "@foreign-views/swiftui/react";
```

Use [the import table](docs/sdk.md#choose-an-import) to find a view or type. For plain TypeScript, use constructors from the toolkit root, such as `new NSButton(...)` from `@foreign-views/appkit`. For JSX, import `runApp`, `nativeComponent` and development state helpers from [`@foreign-views/react`](packages/react) or [`@foreign-views/solid`](packages/solid).

The SDK has seven workspaces under [`packages/`](packages). Apps import the six TypeScript packages by their scoped names. The private [`@foreign-views/native`](packages/native) workspace builds and tests the Swift runtime. Swift apps add the [public package at the repository root](Package.swift) through SwiftPM.

- [`@foreign-views/core`](packages/core) owns the mounted tree, [direct property bindings](docs/bindings.md), scheduling, packet encoder and native bridge. It has no React or Solid dependency.
- [`@foreign-views/appkit`](packages/appkit) exposes AppKit controls, tables and windows directly to TypeScript. See [the counter and Logbook](docs/appkit.md).
- [`@foreign-views/swiftui`](packages/swiftui) and [`@foreign-views/metal`](packages/metal) add typed SwiftUI and Metal views to [mixed windows](docs/hybrid.md).
- [`@foreign-views/react`](packages/react) uses the React reconciler. See the [React counter](docs/sdk.md#react-counter).
- [`@foreign-views/solid`](packages/solid) compiles JSX to Solid's universal renderer and tracks individual property reads. See the [Solid counter](docs/sdk.md#solid-counter).
- [ForeignViewsEmbedded](docs/embedded.md) mounts a local TypeScript panel inside an existing SwiftUI scene. Try [Swatchbook](apps/swatchbook/src/Editor.swift).
- [ForeignViewsNative](packages/native/src/ForeignViewsNative) creates the AppKit window and renders SwiftUI views. SwiftUI interpolates animations and [Metal handles local interactions](docs/metal.md) without sending every frame through JavaScript.

A Bun process hosts one window. A SwiftUI app can embed several independent panels. See the [SDK guide](docs/sdk.md) and [architecture notes](docs/architecture.md) for the details. Use [native navigation](docs/navigation.md) for split views and toolbars. You can also [build an app-owned native module](docs/modules.md) or [call a Swift service](docs/modules.md#call-a-swift-service) from TypeScript, React and Solid.

## Develop and inspect

Start Pulse with `bun run dev pulse --inspect-sources`. In a second terminal, open Inspector with `bun run start inspector`. Select the slider in the hierarchy, then drag the tempo in Pulse. The inspector shows which properties changed and how many bytes crossed the bridge. Try `bun run inspect hit 150 170` to locate a pad, then click it in Pulse and run `bun run inspect explain` to see the resulting changes.

![The native inspector shows a MetalView in Lumen, event timings and the last changed properties](docs/media/inspector-window.jpg)

Inspection is local, opt-in and read-only by default. Use `--inspect` to omit source locations. Labels and actions require [separate flags](docs/inspector.md). Standalone apps disable the inspection endpoint.

Plain TypeScript edits replace the contents of the same AppKit window. Compatible React and Solid edits keep the native window and component state. [Versioned state keys](docs/session.md) can keep specific values across a development remount. Closing the process discards them. Restart after changing window options, the SDK itself or Swift sources.

Run `bun run describe Button` for import paths, accepted props, callbacks and a JSX example. Add `--json` for the [machine-readable reference](docs/sdk.md#look-up-a-component). Use `bun run docs dev` for the [docs site](docs/README.md) or `bun run docs export` for a searchable, self-contained `.build/Foreign-Views-Docs.html`. See the [performance guide](docs/performance.md) for measurement scope and workload details.

## Verify and package

Run `bun run test` for Bun tests across packages, apps and tools. To focus on one feature, try `bun test ./apps/pulse/tests` for [React and Solid parity](apps/pulse/tests). Both renderers use the [same test utilities](packages/core/src/testing.ts) to [exercise views without opening a window](docs/sdk.md#test-a-view-without-a-window).

The default `bun run check` verifies generated files and TypeScript, runs the Bun and Swift suites, renders Metal frames offscreen and checks the size of both signed TinyWindow builds. It requires **100% line coverage** for TypeScript and Swift package sources.

Use `bun run check --help` to find individual checks. For example, `bun run check coverage --ts` measures just the Bun suite and `bun run check projects --swiftui` exercises generated reading trackers.

### Verify without taking focus

Native checks run **offscreen by default**. They use a real AppKit event loop and responder chain. `bun run check loop` fails if a test app activates or its window becomes key. For a [hidden PNG preview](docs/sdk.md#window-snapshots), run `bun run snapshot lumen`.

Use `FOREIGN_VIEWS_OFFSCREEN=1 bun run dev pulse` to run a development host offscreen. Stop it with Control-C. The same flag works when invoking an executable directly. Finder and Launch Services are outside this mode. Custom native code must keep windows, sheets and activation calls out of the test path.

### Build a signed app

Run `bun run build mail` for a signed Mail demo, or `bun run build mail --jsc` to package it with [system JavaScriptCore](docs/standalone.md). Neither command opens a window. Use `bun run build --all` for all 13 apps or `bun run build --all --jsc` for the nine compatible demos. Run `bun run check size --all` to compare [signed bundle sizes](docs/standalone.md#catch-regressions).

By default, twelve apps include Bun, their dependencies and the Swift library. Swatchbook uses a Swift executable and local scripts with JavaScriptCore. All thirteen include the Foreign Views license and use local ad hoc signatures. Distribution with Developer ID and notarization is a separate step.

To work directly on the [Swift package](packages/native), run `bun run --cwd packages/native build`. Prepare demo frames with `bun tools/check/scenes.ts` before running `bun run --cwd packages/native test`.

### Compare performance

Run `bun run bench --help` to see the benchmarks and their options. Try `bun run bench compare` for [React and Solid](docs/comparison.md) or `bun run bench desktop` to compare [seven Pulse releases](docs/desktop-benchmarks.md) after checking the [required tools](benchmarks/desktop/README.md).

The launch, Pulse, embedded and Mail window benchmarks need a dedicated display session. In that session, try `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --smoke` for a short run. Add `--frames` to the [Pulse](docs/window-benchmarks.md#pulse), [embedded](docs/embedded.md#compare-the-hosts) or [Mail](docs/mail-performance.md) benchmark to measure visible changes. The same opt-in enables visible checks. An explicit `FOREIGN_VIEWS_OFFSCREEN=1` always takes priority.

## License

Foreign Views is available under the [MIT License](LICENSE).
