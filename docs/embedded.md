# Embed TypeScript in a SwiftUI app

Use [ForeignViewsEmbedded](../packages/native/src/ForeignViewsEmbedded) when an existing Swift app should keep its own scenes, menus, state and lifecycle. Swift passes a value into a subtree and handles typed replies. The subtree uses real SwiftUI views and AppKit controls, including [your own modules](#link-a-custom-native-control).

[Swatchbook](../apps/swatchbook/src/Editor.swift) hosts two independently mounted color editors. Swift owns the preview and both colors. Change one hue, switch renderers and reverse the colors. Compare the [imperative](../apps/swatchbook/src/panels/AppKit.ts), [React](../apps/swatchbook/src/panels/React.tsx) and [Solid](../apps/swatchbook/src/panels/Solid.tsx) implementations.

![Two TypeScript editors in a Swift gradient designer](media/swatchbook-window.jpg)

```sh
bun run start swatchbook
```

Press ⌘1–6 to choose a preset, ⌘R to reverse, ⌘P for a clean preview or ⇧⌘C to copy the SwiftUI gradient. Change the angle by dragging the dial or using the arrow keys. The demo runs locally.

## Choose a host

| | Bun application | Swift application |
| --- | --- | --- |
| Entry | `runApp` or `launch` | SwiftUI `App` and one or more `ForeignView` values |
| JavaScript | Bun worker with Bun and Node APIs | A private JavaScriptCore context and serial queue per panel |
| Build | `bun run dev`, then `bun run build` | `bun run embed`, then build the Swift application |
| UI lifetime | One native window per process | Swift owns the scene and each panel’s identity |
| Updates | Binary commits across `bun:ffi` | The same commits via an in-process callback |
| Debugging | Inspector and live edits | Rebundle and rebuild the resource. Use the host’s error view. |

Pick Bun for a TypeScript application that needs file access, workers, the inspector or hot reload. Pick a Swift host to add a feature to an existing app, use its own scene lifecycle or keep the JavaScript runtime in the system frameworks. A Swift host needs Bun only during development and bundling.

To keep TypeScript in charge of the whole window while using JavaScriptCore, use [the standalone build](standalone.md). This uses the same entry as the Bun application and generates a Swift executable.

## Mount a counter

Use macOS 26 or newer and Swift 6.2 or newer. Follow [setup](../README.md#set-up-the-sdk). The SDK TypeScript packages are local workspaces. For an independent app, follow [the starter guide](sdk.md#start-an-independent-project) and create the panel inside that project.

Save this as `Panel.ts`. Call `embed` exactly once at the top level. The builder creates a retained button. Each click sends a delta to Swift. A new input changes its title without replacing the control.

```ts
import { button, NSButton } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";

embed<number, number>((count, send) => {
  const view = new NSButton({
    title: "Count " + count,
    onPress() { send(1); },
  });
  return {
    view,
    update(next) { view.set({ title: "Count " + next }); },
  };
}, { requires: [button] });
```

```sh
bun run embed Panel.ts Resources/Panel.js
```

Add the generated script to your app target’s **Copy Bundle Resources**. In Xcode, add [the repository](https://github.com/851-labs/foreign-views) as a Swift package and select **ForeignViewsEmbedded** for your app target. Pin the same Git revision as your TypeScript checkout. Run `git rev-parse HEAD` there to obtain the full hash. For SwiftPM, replace `YOUR_SDK_COMMIT` below with that hash.

```swift
// In Package.dependencies
.package(url: "https://github.com/851-labs/foreign-views.git",
         revision: "YOUR_SDK_COMMIT")

// In your target's dependencies
.product(name: "ForeignViewsEmbedded", package: "foreign-views")
```

For a local checkout, point SwiftPM at the [repository root](../Package.swift) as in [this consumer](../benchmarks/embedded/Package.swift). For a standalone starter, point Xcode at `vendor/foreign-views/packages/native`. The SDK and the bundled script must agree on the wire schema. Rebuild the panel after an SDK update.

```swift
import ForeignViewsEmbedded
import SwiftUI

struct PanelView: View {
    let script: URL
    @State private var count = 0
    @State private var attempt = 0

    var body: some View {
        ForeignView(ForeignProgram<Int, Int>(script: script), input: count) { delta in
            count += delta
        } failure: { error in
            VStack {
                Text(error.message)
                Button("Retry") { attempt += 1 }
            }
        }
        .id(attempt)
        .frame(width: 200, height: 60)
    }
}
```

Place this in your scene.

```swift
if let script = Bundle.main.url(forResource: "Panel", withExtension: "js") {
    PanelView(script: script)
} else {
    Text("Add Panel.js to Copy Bundle Resources.")
}
```

In a SwiftPM resource target, use `Bundle.module` and the resource rules of that target. A bundled file URL is required. The local script is part of your application. Load only code you trust.

## Use JSX

The same Swift scene accepts either of the following entries. Choose the corresponding starter or use the full repo. Give `bun run embed` the TSX file and the same output path.

### React

```tsx
import { embed } from "@foreign-views/react/embedded";
import { Button } from "@foreign-views/swiftui/react";

embed<number, number>(({ input, send }) => (
  <Button label={"Count " + input} onPress={() => send(1)}/>
));
```

### Solid

```tsx
/** @jsxImportSource @foreign-views/solid */
import { embed } from "@foreign-views/solid/embedded";
import { Button } from "@foreign-views/swiftui/solid";

embed<number, number>(props => (
  <Button label={"Count " + props.input} onPress={() => props.send(1)}/>
));
```

Keep reads of `props.input` inside reactive expressions. Destructuring once at the top of a Solid component captures the initial value. The file pragma selects the Solid compiler. You may also pass `--solid`.

## State and lifetime

1. Swift uses `Encodable & Equatable & Sendable` for input and `Decodable & Sendable` for replies. Match those shapes in TypeScript. These are JSON values. Use strings for identifiers above JavaScript’s safe integer range. Treat a Date as an explicit string or timestamp on both ends.
2. A changed input updates the existing tree. Swift calls the latest message handler even if the input stays equal. The app decides what belongs in Swift state. For an increment, send a delta so that two rapid presses can both land before the next input arrives.
3. The [worker](../packages/native/src/ForeignViewsEmbedded/ScriptWorker.swift) evaluates a bundled script away from the main actor. TypeScript computes binary changes. The worker copies only the occupied bytes of the typed array and waits for main-actor validation. SwiftUI never waits synchronously for the script. Native actions return through a queue.
4. A new script URL or Swift identity starts a new lifetime. A disappearance retires the tree, detaches controls, schedules renderer cleanup and cancels timers. Late commits and messages from that lifetime are ignored. Use the optional `dispose` for imperative cleanup, React effects or Solid `onCleanup` as appropriate.
5. A startup exception, invalid commit or message decoding failure replaces the affected panel with its failure view. Supply a recovery action or accept the default text. Incrementing the Swift identity retries. The neighboring panel keeps its own context and registrations.

The [environment](../packages/core/src/embedded/environment.ts) provides ECMAScript, a UTF-8 encoder, basic console logging, a monotonic clock, timers, microtasks and a small abort signal for paged controls. There is no DOM, Node module loader, Bun FFI, general file or network API in the script environment. Put those capabilities in a deliberately linked module or handle a typed request in Swift. Application menus belong to the Swift app. Only a deliberately embedded WebKit view renders HTML.

The runtime accepts one local UTF-8 script up to 16 MiB, JSON messages up to 4 MiB in each direction, binary commits up to 64 MiB and up to 2,048 active timers per panel. These are resource guards. Every panel shares the app process. An infinite loop can occupy its worker. Native failures and process-wide resource exhaustion can still terminate the app. Prefer a few useful features per scene over a separate VM per list row.

## Link a custom native control

[The comparison project](../benchmarks/embedded) builds the same module into two hosts. Follow the [module guide](modules.md) to create `foreign-views.json`, `native/module.json` and the Swift implementation.

```sh
bun run modules --swift benchmarks/embedded
bun run modules --check --swift benchmarks/embedded
```

Substitute your app directory for `benchmarks/embedded`. In a generated starter, `bun run modules --swift` already points at its own root. The generator writes a TypeScript contract next to the app manifest and a `ForeignViews.generated.swift` file next to each module manifest. Keep generated files out of the handwritten `sources` list.

- Make each module its own Swift target. Include the generated Swift and handwritten sources in that target. Link the **ForeignViewsModules** product. Put any local package products the module uses in the target’s own dependencies.
- Link the component target and **ForeignViewsEmbedded** to the app. Install the factories when creating the program. For several modules, qualify each `ForeignViewsBindings` with its target name.
- Pass `{ requires: requiredViews }` from the generated TypeScript module to `embed`. This checks the contracts for the installed factories before mounting.

```swift
let program = ForeignProgram<Int, String>(script: script) { registry in
    try PanelMeasurement.ForeignViewsBindings.install(in: registry)
}
```

The [Swift host](../benchmarks/embedded/host/App.swift) and [TypeScript entry](../benchmarks/embedded/embedded.ts) use this path. A factory is installed once per panel lifetime. Change the Swift identity if the required factories change.

## Verify integration

```sh
bun run check embedded
bun run check swift-consumer
bun run check swift-consumer --github
```

Checks launch hidden by default. The two Swift executables choose [OffscreenHost](../packages/native/src/ForeignViewsEmbedded/OffscreenHost.swift) before starting a SwiftUI scene. This lets them run real controls and message handlers without asking AppKit to activate. For an app with its own Swift entry point, follow the [Swatchbook example](../apps/swatchbook/src/Swatchbook.swift). Custom code is responsible for keeping any additional windows hidden.

The first command relocates the signed Swatchbook bundle, checks the native button actions and visible hex fields, switches all three renderers, closes the last window and type-checks the exported SwiftUI. The second generates a new project, builds a Swift app from the vendored package and verifies a custom control after removing the source tree. This works from a source archive without Git metadata. The last command requires a Git checkout and also fetches the checkout’s exact commit from GitHub into a fresh SwiftPM cache. That commit must already be public. [Swift tests](../packages/native/Tests/ForeignViewsEmbeddedTests/EmbeddedTests.swift) cover lifetime, message routing, retries and failed scripts.

## Compare the hosts

Run these one at a time in an active desktop session. Keep each small fixture window visible.

```sh
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench embedded
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench embedded --frames
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench embedded --frames --settled
```

The [runner](../benchmarks/embedded/run.ts) builds two signed release apps. They share the [same counter](../benchmarks/embedded/panel.ts), a SwiftUI parent, an actual [AppKit button and color panel](../benchmarks/embedded/native/Probe.swift), 320 × 180 points of content, and one icon. The component exists in the benchmark only. It invokes the button’s native target and action. TypeScript increments the count, then patches the retained control. Each host sent 4,892 bytes over 62 commits for one mount and 61 changes.

Measured on an M4 Max with macOS 27.2.1, Swift 6.4.4 and Bun 1.4.5. Each command warmed up both apps once, then alternated which app launched first across eight fresh process pairs. The table reports the median across runs. For later actions, each process first reports its own median and nearest-rank p95 for 60 samples. The first action is always separate.

| Capture off | Bun window | Swift scene |
| --- | ---: | ---: |
| Total bytes of files in bundle | 92,254,810 | 3,813,600 |
| Process footprint 150 ms after layout | 30.96 MiB | 27.17 MiB |
| Launch to attached panel after layout | 187.52 ms | 192.81 ms |
| First action to native update | 0.72 ms | 0.68 ms |
| Later actions to native update, median | 0.35 ms | 0.30 ms |
| Later actions to native update, p95 | 0.66 ms | 0.48 ms |

The Swift bundle was about 24 times smaller. Its 35,652-byte script uses the system JavaScriptCore framework. The Bun app carries its own runtime. Memory is one physical-footprint sample for the whole process. These numbers do not isolate a panel’s incremental cost inside a larger Swift application.

The parent samples the system monotonic clock just before spawning the executable. The child samples it after mounting, attaching the button to a visible window, layout and a display request. This includes executable launch and excludes compilation, Launch Services and physical presentation. Startup ranges overlapped. Button timings include target dispatch, the worker round trip and the native property update. They exclude a physical mouse and rendering the resulting frame.

### Visible response

The optional [observer](../benchmarks/embedded/native/Frames.swift) uses ScreenCaptureKit for its own synthetic window. It waits for a complete blue frame before pressing. Subsequent red and blue frames confirm each change before the next press. The code reads twelve pixel samples and a [display timestamp](https://developer.apple.com/documentation/screencapturekit/scstreamframeinfo/displaytime), retains no images and captures no audio. The display reported a maximum 120 Hz. The measurement ends at the corresponding window frame, before physical scanout.

| Delay before starting observation | Bun first | Swift first | Bun later median / p95 | Swift later median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 150 ms | 5.59 ms | 26.06 ms | 7.96 / 9.72 ms | 7.43 / 14.35 ms |
| 150 ms, independent repeat | 6.55 ms | 25.21 ms | 8.00 / 9.64 ms | 7.50 / 14.38 ms |
| 1,000 ms with `--settled` | 6.00 ms | 7.09 ms | 7.87 / 9.99 ms | 7.34 / 9.75 ms |

All 2,928 expected changes reached the observed frames in the three timed runs. The early Swift scene showed a longer first-frame delay in both trials even though the first native update took less than a millisecond at the median. Increasing the wait narrowed the difference. The measurement cannot attribute that delay to a specific animation, compositor or runtime. Avoid extrapolating this small button workload to scrolling, startup on other hardware or a large existing app.
