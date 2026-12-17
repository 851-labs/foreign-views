# Build a standalone app with JavaScriptCore

Use the same `src/main.ts` and UI under two runtimes. Develop with Bun, including live reload and inspection. For release, keep Bun when the app needs its APIs. If all you need is local JavaScript, native controls and linked Swift services, `--jsc` builds a smaller app using the JavaScriptCore framework on the user's Mac.

## Try both builds

Start in the Foreign Views checkout after [setup](../README.md#open-a-native-window).

```sh
bun run build pulse
bun run build pulse --jsc
open "Pulse React.app"
open ".build/jsc/Pulse React.app"
```

Compare [the React entry](../apps/pulse/src/main.ts) with [Solid](../apps/pulse-solid/src/main.ts) or [imperative TypeScript](../apps/scope/src/main.ts). Replace `pulse` with `pulse-solid` or `scope` to run them. Add `--open` to open a build directly. The two builds have separate paths and identifiers. A failed compile or signature check leaves the previous bundle in place.

From the checkout root, `bun run build --all` builds all 13 demos with their default runtimes. Use `bun run build --all --jsc` to build the nine compatible JavaScriptCore windows. Both commands leave the apps closed.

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

The small runtime provides `console`, `performance.now`, `TextEncoder`, `crypto.randomUUID`, timers and a minimal `AbortController` for SDK requests. There is no general Web Crypto implementation. Do not assume `fetch`, a DOM, Node built-ins, `Buffer`, Bun globals, worker threads or process environment variables exist. The [bundler](../tools/cli/embed.ts) rejects static built-in imports and flags common uses of missing globals. It cannot prove an arbitrary dependency will run. Test the actual release, including deferred callbacks.

In a [440-launch comparison](window-benchmarks.md#the-same-source-on-bun-and-javascriptcore), four JavaScriptCore label apps occupied 3.81–3.94 MiB each, compared with 88.14–88.26 MiB for the same source under Bun. The median memory saving was about 5.5–6 MiB per app. These were small test windows with a measurement library. Your application code, icons, native modules and resources also contribute to the final size.

The [Pulse comparison](window-benchmarks.md#sustained-interaction-on-both-runtimes) drove the same grid in React and Solid. The median time to first motion differed by less than one 120 Hz capture interval between the runtimes. Both displayed every sampled playback step. A handwritten SwiftUI version showed earlier motion and used less CPU.

See [seven builds of the same Pulse app](desktop-benchmarks.md) for signed and zipped sizes, build times and a cached rebuild after a single edit.

## What ships in the app

The [release builder](../tools/cli/build.ts) checks which imports survive Bun’s production bundling step. It can leave out **34 groups** of native code before Swift compiles the host.

- Nineteen view implementations cover SwiftUI layouts and controls, images, lists, Metal and WebKit. Both JSX renderers keep text support for implicit text children.
- Fourteen AppKit controls include tables, the [summary list](mail-table.md), search and editing.
- [Window navigation](navigation.md) shares one controller for split panes, sidebars and toolbars. Mail keeps it and both list implementations because you can switch lists while the app runs.

The [feature map](../tools/cli/release/native-features.ts) uses each module’s contribution across every output. A re-export that contributes zero bytes can disappear. [Swatchbook](../tools/cli/release/panel-host.ts) combines the requirements of all three panel scripts. The compiler flags affect just the SDK’s native target and form part of the SwiftPM cache key. The shared tree, schema, root stack, registry, event delivery and app-declared modules stay available.

Development, previews and direct SwiftPM builds keep the full host. Release builds fall back to it for unrecognized graphs. If you construct raw view tags or module names dynamically, pass `--all-native`. That includes all built-in implementations. Third-party modules still require explicit registration.

### Measured size

The figures sum regular file lengths inside ad hoc signed arm64 apps, including icons, resources and executables. These are uncompressed sizes on one Mac with Bun 1.4.5 and Swift 6.4.4. All label builds used the same assets. Mail uses its own icon.

| App | Bun | System JavaScriptCore | Pure Swift |
| --- | ---: | ---: | ---: |
| One label, [previous selection](https://github.com/851-labs/foreign-views/commit/af5f798) | 87.882 MiB | 3.531 MiB | 1.372 MiB |
| One label, SDK-wide selection | 86.923 MiB | 2.577 MiB | 1.372 MiB |
| Same label, `--all-native` | 88.199 MiB | 3.832 MiB | 1.372 MiB |
| Mail with SDK-wide selection | 87.552 MiB | 3.177 MiB | 1.494 MiB |

The [Swift reference](../benchmarks/bundle-size/Reference.swift) uses AppKit and SwiftUI with the same icon and license as its counterpart. The three label rows share a single native reference. The [native Mail reference](../benchmarks/bundle-size/Mail.swift) has three panes, search, message actions and a composer. It has a smaller dataset and one list implementation, so the Mail difference includes application code as well as runtime overhead.

Compared with `--all-native`, automatic selection saved **1,337,168 bytes** with Bun and **1,315,488 bytes** with JavaScriptCore for the label. Compared with the previous selection, Mail shrank by 656,832 and 658,988 bytes respectively. These figures measure disk size only.

To compare your own app, run the following in a generated React project, replacing `MyCounter` with the project name. Repeat with `--jsc` and `dist/jsc/MyCounter.app` for the system runtime.

```sh
bun run build
find dist/MyCounter.app -type f -exec stat -f %z {} + | awk '{bytes += $1} END {print bytes}'
bun run build --all-native
find dist/MyCounter.app -type f -exec stat -f %z {} + | awk '{bytes += $1} END {print bytes}'
```

Run `bun run bench size` in the SDK checkout to regenerate the current rows. The [runner](../benchmarks/bundle-size/run.ts) builds both label variants in separate directories, checks framework links and verifies the same initial tree with both settings. It writes the totals to `.build/bench/sizes.json`. The historical row used the previous SDK.

### Catch regressions

`bun run check` includes `bun run check size` for both label builds. For the full local check, run `bun run check size --all` in the SDK checkout. It runs the size, feature selection, lazy import and panel tests first, then builds and compares 24 signed Mac apps (13 Bun and 11 JavaScriptCore). These checks run locally. Pushing a commit or opening a pull request does not start a build. The [packaging checks](../tools/check/release/bundles.ts) also verify native symbols, framework links and startup offscreen. [Graph tests](../tools/tests/native-features.test.ts) cover React, Solid and imperative TypeScript.

The [baseline](../benchmarks/bundle-size/baseline.json) records logical bytes for regular files. Symlinks contribute zero. Each app has independent allowances of 96 KiB for the entire app, 64 KiB for native code and 16 KiB for JavaScriptCore scripts or 96 KiB for the Bun executable including its runtime. Frameworks count toward native bytes. The JavaScriptCore executable counts there too. Swatchbook’s three scripts share one allowance. A smaller icon cannot offset an oversized executable.

For an intentional increase, first inspect the byte delta, toolchain and new imports. Run `bun run check size --all` on arm64 to build all 24 bundles and review the comparison. Only `bun tools/check/release/size.ts --update` replaces the baseline. It requires all 24 signatures. Review the diff, explain any increases and rerun `bun tools/check/release/size.ts`. Ordinary comparisons never update limits.

## From the entry point to the window

1. Bun compiles local sources into one script of at most 16 MiB. The [window runtime](../packages/core/src/embedded/window.ts) replaces the Bun launcher during bundling. The API used by the entry and components stays the same.
2. SwiftPM links the [application delegate](../packages/native/src/ForeignViewsEmbedded/Standalone.swift), [module registry](modules.md) and local Swift dependencies. The signed bundle includes `Contents/Resources/Main.js`, the icon, license and any linked package resources.
3. The delegate loads the local script on a [private serial queue](../packages/native/src/ForeignViewsEmbedded/ScriptWorker.swift). The entry checks native requirements before opening a window. The [same code](../packages/native/src/ForeignViewsNative/WindowPresentation.swift) constructs the window and menus for both runtimes.
4. The renderer commits through the same [binary protocol](architecture.md). The worker copies the occupied packet bytes before JavaScriptCore can move the underlying buffer. Native controls and packet application stay on the main actor. Events return asynchronously to the script queue.
5. Closing the window unmounts the tree, cancels timers and services and releases the context. Swift-owned [panels](embedded.md) use an independent lifetime and have no permission to create or close the enclosing app window.

Use trusted local code. The build includes no remote updater. These are ad hoc signed development bundles for local testing. Distribution signing and notarization are separate steps.

## Verify the release

Run the executable directly to see errors on stderr. Add `FOREIGN_VIEWS_TRACE=1` to log per-commit sizes and times to stdout. Both release modes exclude the development inspector and file watcher.

When staging a release, the [builder](../tools/cli/release/bundle.ts) leaves SwiftPM’s debugging files in the build directory. It removes the object-file map from copies of the Swift host and libraries before signing them. That map includes absolute paths on the build machine. Keep the matching local dSYM if you need to symbolicate a crash. Review strings and resources supplied by the app or its dependencies separately.

```sh
FOREIGN_VIEWS_TRACE=1 ".build/jsc/Pulse React.app/Contents/MacOS/Pulse React"
bun run check jsc
bun run check controls
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --jsc --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --frames --jsc --smoke
```

`bun run check jsc` builds and launches nine compatible demos. Logbook and Inspector import Node APIs. Relay needs Bun to decompress data. Swatchbook already owns its own Swift application. `bun run check controls` verifies real slider, switch and button events. `bun run check projects`, `bun run check projects --swiftui` and `bun run check swiftpm` cover independent projects and local libraries after removing their temporary source directories.

For comparable launch and footprint results, omit `--smoke`. See the [window benchmark](window-benchmarks.md) for the measurement boundaries.
