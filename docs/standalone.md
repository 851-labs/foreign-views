# Build a standalone app with JavaScriptCore

Use the same `main.ts` and UI under two runtimes. Develop with Bun, including live reload and inspection. For release, keep Bun when the app needs its APIs. If all you need is local JavaScript, native controls and linked Swift services, `--jsc` builds a smaller app using the JavaScriptCore framework on the user's Mac.

## Try both builds

Start in the Foreign Views checkout after [setup](../README.md#open-a-native-window).

```sh
bun run build pulse
bun run build pulse --jsc
open "Pulse React.app"
open ".build/jsc/Pulse React.app"
```

Compare [the React entry](../apps/pulse/main.ts) with [Solid](../apps/pulse-solid/main.ts) or [imperative TypeScript](../apps/scope/main.ts). Replace `pulse` with `pulse-solid` or `scope` to run them. Add `--open` to open a build directly. The two builds have separate paths and identifiers. A failed compile or signature check leaves the previous bundle in place.

Inside a [generated project](sdk.md#start-an-independent-project), use these commands.

```sh
bun run build
bun run build --jsc
open dist/jsc/MyCounter.app
```

Replace `MyCounter` with your project name. The Bun build stays at `dist/MyCounter.app`. For a custom directory outside the starters, use `bun run build --project path/to/MyApp --jsc` from the SDK checkout. Add `--solid` when that project uses Solid. Without `--dist` the checkout places the JavaScriptCore app in `.build/jsc`.

## Choose a runtime

| Capability | Bun release | JavaScriptCore release |
| --- | --- | --- |
| Entry | TypeScript, React or Solid | Same entry, open the window synchronously |
| JavaScript runtime | Bun in the executable | System JavaScriptCore on a serial queue |
| Native UI | AppKit, SwiftUI, Metal, optional WebKit | Same native views, menus and modules |
| Native calls | `bun:ffi` and a Swift library | In-process callbacks and a linked Swift executable |
| Files, network, subprocesses | Bun and supported Node APIs | Add an explicit [Swift service](modules.md#call-a-swift-service) |
| Timers and promises | Bun | Dispatch timers, ECMAScript promises and microtasks |
| Window count | One per process | One per process |
| Existing Swift scene | See [embedding](embedded.md) | Embed a panel when Swift should own the scene |

Both build paths use Bun at build time. Neither requires a separate Bun installation on the receiving Mac. JavaScriptCore evaluates code without a browser. An explicit WebKit view still has its own document. The app's JavaScriptCore context cannot read that document through a DOM global.

The small runtime provides `console`, `performance.now`, `TextEncoder`, `crypto.randomUUID`, timers and a minimal `AbortController` for SDK requests. There is no general Web Crypto implementation. Do not assume `fetch`, a DOM, Node built-ins, `Buffer`, Bun globals, worker threads or process environment variables exist. The [bundler](../tools/embed.ts) rejects static built-in imports and flags common uses of missing globals. It cannot prove an arbitrary dependency will run. Test the actual release, including deferred callbacks.

In a [440-launch comparison](window-benchmarks.md#the-same-source-on-bun-and-javascriptcore), four JavaScriptCore label apps occupied 3.81–3.94 MiB each, compared with 88.14–88.26 MiB for the same source under Bun. The median memory saving was about 5.5–6 MiB per app. These were small test windows with a measurement library. Your application code, icons, native modules and resources also contribute to the final size.

The [Pulse comparison](window-benchmarks.md#sustained-interaction-on-both-runtimes) drove the same grid in React and Solid. The median time to first motion differed by less than one 120 Hz capture interval between the runtimes. Both displayed every sampled playback step. A handwritten SwiftUI version showed earlier motion and used less CPU.

## What ships in the app

Adding a TypeScript API and adding machine code to every app are separate decisions. Type declarations disappear during bundling. Shared schema entries, registration code and icons still have a cost. The release builder now reads Bun’s **retained inputs** after tree shaking and compiles two groups of Swift code independently.

- Import [window navigation](navigation.md) from React, Solid or AppKit to get native split panes, toolbar and sidebar controllers. They share one implementation.
- Use [the AppKit summary list](mail-table.md) to get its table, reusable cells and row actions. Mail keeps both groups because it can switch lists while running.

The [builder](../build.ts) checks the bundle once, before SwiftPM runs. A barrel re-export that contributes zero bytes does not turn on a feature. The generated [Swift package](../tools/modules.ts) applies omissions only to the SDK’s native target. The manifest forms part of the build cache key. Development and Swift-owned panels keep the complete host, so adding an import during hot reload never requires a new binary.

Use normal component imports. If a low-level renderer constructs raw view tags or module names at runtime, pass `--all-native` to keep every built-in implementation. An unrecognized bundle graph also keeps the full host. The switch does not add third-party modules or change the JavaScript runtime. Other built-in controls are still compiled together.

### Measured size

Each column below is the sum of file lengths in an ad hoc signed arm64 `.app`, including the icon, resources and executable. These are uncompressed file sizes on one Mac with Bun 1.4.5. The two label builds used identical source and assets. Mail has a different icon.

| App | Bun | System JavaScriptCore | Pure Swift |
| --- | ---: | ---: | ---: |
| One label, automatic selection | 87.882 MiB | 3.531 MiB | 1.372 MiB |
| Same label, `--all-native` | 88.199 MiB | 3.833 MiB | 1.372 MiB |
| Mail, both groups in use | 88.179 MiB | 3.805 MiB | 1.494 MiB |

The [Swift reference](../benchmarks/bundle-size/Reference.swift) uses AppKit and SwiftUI with the same icon and license as its counterpart. The native label is the same build in both rows. The [native Mail reference](../benchmarks/bundle-size/Mail.swift) has three panes, search, message actions and a composer. It has a smaller dataset and one list implementation, so the Mail difference includes application code as well as runtime overhead.

Automatic selection saved **332,864 bytes** with Bun and **316,048 bytes** with JavaScriptCore for the label. Relative to [the SDK before these controls](https://github.com/851-labs/foreign-views/commit/719be01), the label grew by 2,400 and 3,026 bytes respectively. Mail grew by 195,712 and 212,406 bytes. The old Mail already shipped a custom Swift table. These figures measure disk size only. Measure memory and latency separately.

To compare your own app, run the following in a generated React project, replacing `MyCounter` with the project name. Repeat with `--jsc` and `dist/jsc/MyCounter.app` for the system runtime.

```sh
bun run build
find dist/MyCounter.app -type f -exec stat -f %z {} + | awk '{bytes += $1} END {print bytes}'
bun run build --all-native
find dist/MyCounter.app -type f -exec stat -f %z {} + | awk '{bytes += $1} END {print bytes}'
```

[Graph tests](../tools/tests/native-features.test.ts) cover all three adapters. The [packaging checks](../tools/verify-bundles.ts) inspect Swift symbols in both Pulse apps and Mail, then launch the apps offscreen.

## From the entry point to the window

1. Bun compiles local sources into one script of at most 16 MiB. The [window runtime](../packages/core/src/embedded/window.ts) replaces the Bun launcher during bundling. The API used by the entry and components stays the same.
2. SwiftPM links the [application delegate](../native/Sources/ForeignViewsEmbedded/Standalone.swift), [module registry](modules.md) and local Swift dependencies. The signed bundle includes `Contents/Resources/Main.js`, the icon, license and any linked package resources.
3. The delegate loads the local script on a [private serial queue](../native/Sources/ForeignViewsEmbedded/ScriptWorker.swift). The entry checks native requirements before opening a window. The [same code](../native/Sources/ForeignViewsNative/WindowPresentation.swift) constructs the window and menus for both runtimes.
4. The renderer commits through the same [binary protocol](architecture.md). The worker copies the occupied packet bytes before JavaScriptCore can move the underlying buffer. Native controls and packet application stay on the main actor. Events return asynchronously to the script queue.
5. Closing the window unmounts the tree, cancels timers and services and releases the context. Swift-owned [panels](embedded.md) use an independent lifetime and have no permission to create or close the enclosing app window.

Use trusted local code. The build includes no remote updater. These are ad hoc signed development bundles for local testing. Distribution signing and notarization are separate steps.

## Verify the release

Run the executable directly to see errors on stderr. Add `FOREIGN_VIEWS_TRACE=1` to log per-commit sizes and times to stdout. Both release modes exclude the development inspector and file watcher.

When staging a release, the [builder](../tools/bundle.ts) leaves SwiftPM’s debugging files in the build directory. It removes the object-file map from copies of the Swift host and libraries before signing them. That map includes absolute paths on the build machine. Keep the matching local dSYM if you need to symbolicate a crash. Review strings and resources supplied by the app or its dependencies separately.

```sh
FOREIGN_VIEWS_TRACE=1 ".build/jsc/Pulse React.app/Contents/MacOS/Pulse React"
bun run check:jsc
bun run check:controls
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:launch --jsc --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:pulse:frames --jsc --smoke
```

`check:jsc` builds and launches nine compatible demos. Logbook and Inspector import Node APIs. Relay needs Bun to decompress data. Swatchbook already owns its own Swift application. `check:controls` verifies real slider, switch and button events. `check:projects`, `check:swiftui-projects` and `check:swiftpm` cover independent projects and local libraries after removing their temporary source directories.

For comparable launch and footprint results, omit `--smoke`. See the [window benchmark](window-benchmarks.md) for the measurement boundaries.
