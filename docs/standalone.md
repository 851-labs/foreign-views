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
