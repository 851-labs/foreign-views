# Foreign Views SDK guide

Start with [Your first app](https://foreign-views.lil.tech/) or run `bun run docs export` from the repo root and open `.build/Foreign-Views-Docs.html` offline. Run examples from this checkout after [setup](../README.md#set-up-the-sdk). Bun resolves the SDK packages through local workspaces. For a separate directory, [start an independent project](#start-an-independent-project).

## Choose an import

Choose the toolkit that owns the view, then pick the entry point for your renderer. For example, a React component imports a vertical stack with `import { VStack } from "@foreign-views/swiftui/react"`.

| UI packages | TypeScript constructors | React JSX | Solid JSX |
| --- | --- | --- | --- |
| [SwiftUI](hybrid.md) · stacks, controls and `WebView` | [`@foreign-views/swiftui`](https://foreign-views.lil.tech/api/packages/swiftui) | [`@foreign-views/swiftui/react`](https://foreign-views.lil.tech/api/packages/swiftui/react) | [`@foreign-views/swiftui/solid`](https://foreign-views.lil.tech/api/packages/swiftui/solid) |
| [AppKit](navigation.md) · split panes, toolbars and sidebars | [`@foreign-views/appkit`](https://foreign-views.lil.tech/api/packages/appkit) | [`@foreign-views/appkit/react`](https://foreign-views.lil.tech/api/packages/appkit/react) | [`@foreign-views/appkit/solid`](https://foreign-views.lil.tech/api/packages/appkit/solid) |
| [Metal](metal.md) · `MetalView` | [`@foreign-views/metal`](https://foreign-views.lil.tech/api/packages/metal) | [`@foreign-views/metal/react`](https://foreign-views.lil.tech/api/packages/metal/react) | [`@foreign-views/metal/solid`](https://foreign-views.lil.tech/api/packages/metal/solid) |

Import `List` and its `ListProps<T>` type together from the SwiftUI entry for [React](../packages/swiftui/src/react-list.tsx) or [Solid](../packages/swiftui/src/solid-list.ts). Use `import type` from `@foreign-views/swiftui` for `Wave` and `WebProps`, from `@foreign-views/metal` for `MetalProps` and from `@foreign-views/core` for shared `Style` fields.

### Renderers and core

Use the renderer package for `runApp`, `openWindow` and `nativeComponent`. It also provides helpers to keep state through a development edit.

- [`@foreign-views/react`](https://foreign-views.lil.tech/api/packages/react) reconciles React elements and provides `useHotState`. Import standard hooks from `react`.
- [`@foreign-views/solid`](https://foreign-views.lil.tech/api/packages/solid) handles reactive updates and provides `createHotSignal`. Keep `@jsxImportSource @foreign-views/solid` in Solid files and import signals and effects from `solid-js`.
- [`@foreign-views/core`](https://foreign-views.lil.tech/api/packages/core) handles shared types, the mounted tree, events, bindings and the Swift bridge.

The seventh SDK workspace, [`@foreign-views/native`](../packages/native), is private. Run `bun run --cwd packages/native build` from the SDK root to build the Bun host. To test it, prepare the demo scenes with `bun tools/check/scenes.ts`, then run `bun run --cwd packages/native test`.

Run `bun run build --jsc` in a starter to try a [smaller standalone build](standalone.md). Keep the default Bun release for Node imports, filesystem access and other Bun APIs.

To use a panel in an existing Swift app, follow [Embed TypeScript in SwiftUI](embedded.md). Each renderer exposes an `/embedded` entry point. The [public Swift package at the repository root](../Package.swift) supplies `ForeignViewsEmbedded` for the host and `ForeignViewsModules` for custom components.

## Look up a component

```sh
bun run describe
bun run describe Button
bun run describe Toggle --json
bun run describe --all --json
```

Use `describe` to find the TypeScript, React and Solid import paths for a built-in view. A question mark marks an optional prop. The examples are JSX expressions you can paste inside a component after importing the named views. JSON output includes the toolkit, native field names and encodings, callback signatures and input events. In TypeScript, use the same data without starting a window.

```ts
import { describeComponent } from "@foreign-views/core/describe";

const { toolkit, props, handlers } = describeComponent("Toggle");
console.log(toolkit);                  // "swiftui"
console.log(props.value.wire);          // [{ field: "checked", encoding: "bool" }]
console.log(handlers.onChange.events);  // ["toggle"]
```

The development renderer points out unsupported keys like `Button.onClick` and suggests `onPress`. It checks supplied handler types and simple values. Run TypeScript for required props and cross-field constraints. After editing [the component definitions](../packages/core/src/components.ts), use `bun run catalog` to regenerate the reference. `bun run check` verifies the generated file and mounts the examples with both renderers. Custom [native modules](modules.md) use their own typed definitions.

## Run the same counter

For plain TypeScript, use [the AppKit counter](appkit.md#a-complete-counter) or the [editable version](session.md#plain-typescript-and-appkit). The two JSX examples here render a SwiftUI button. Choose a renderer, save its snippet in the repository root and run the command below it. The development runner reads `windowOptions` and renders the default component.

### React counter

Save as `Counter.tsx`.

```tsx
import { useState } from "react";
import { Button, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = { title: "Counter", width: 340, height: 240 };

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>Add one</Button>
    </VStack>
  );
}
```

```sh
bun run dev Counter.tsx
```

### Solid counter

Save as `SolidCounter.tsx`. The Solid version reads a signal with `count()`. The development runner recognizes the `solid-js` and `@foreign-views/solid` JSX import pragmas, the `pulse-solid` target, or an explicit `--solid` flag. Its compiler transforms native JSX and selects Solid’s client runtime. Use uppercase host components.

```tsx
/** @jsxImportSource @foreign-views/solid */
import { createSignal } from "solid-js";
import { Button, Text, VStack } from "@foreign-views/swiftui/solid";

export const windowOptions = { title: "Counter · Solid", width: 340, height: 240 };

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count()}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>Add one</Button>
    </VStack>
  );
}
```

```sh
bun run dev --solid SolidCounter.tsx
```

Click the button, edit its text, and save. Compatible edits preserve hook or signal state. Restart after changing the window options, the SDK, or the native package. For a larger side-by-side example, run `bun run dev pulse` and `bun run dev pulse-solid` in separate terminals. [Pulse](pulse.md) shares one score and implements the same interactions using hooks or a Solid store.

### Preserve selected state during a development remount

Use `useHotState("compose/body", "", 1)` in a React component or `createHotSignal("compose/body", "", 1)` in a Solid component to restore a draft across edit-time remounts. Import the helper from the corresponding Foreign Views adapter. The result follows the framework’s usual state or signal API.

The first argument uniquely identifies the mounted value, the second sets its initial value, and the optional positive integer version defaults to `1`. Bump the version when changing the data format. Keys shared by multiple mounted owners are skipped. Values are local to one development worker. Ordinary unmounts, restarts, and production runs start fresh. Try [the editable draft examples](session.md).

## Window and lifecycle

For a plain TypeScript app, pass a view builder to `runApp` from `@foreign-views/appkit`. It calls `launch` for you. [Logbook’s entry](../apps/logbook/src/main.ts) shows the complete call. For a standalone JSX entry point, call `launch` from `@foreign-views/core` once. It starts AppKit on the main thread and runs the callback on a Bun worker in the same process. Keep initialization that must happen once inside the callback. The development runner already does this for you.

- [React](../apps/pulse/src/main.ts) takes `runApp(windowOptions, createElement(App))`.
- [Compiled Solid](../apps/pulse-solid/src/main.ts) takes `runApp(windowOptions, App)`. To launch a source file without watching, use `runSolid("SolidCounter.tsx")` from `@foreign-views/solid/dev` inside the callback. For custom build tooling, see [the Solid compiler](../packages/solid/src/compiler.ts).
- Both adapters export `openWindow(options)` if you want to defer the first render. The handle exposes `render`, `report`, and `close`. The Bun host supports one window per process. Closing it unmounts the root and ends the app.

Use `host: "appkit"` or `host: "swiftui"` to select [the root hosting mode](hybrid.md). The defaults are AppKit for plain TypeScript and SwiftUI for JSX. `requires` lists the [compiled modules](modules.md) the app needs before startup.

For a native window with resizable columns, place [`SplitView`, `Toolbar` and `Sidebar`](navigation.md) at the root. The [Mail demo](../apps/mail/src/App.tsx) imports these from `@foreign-views/appkit/react`. Use `@foreign-views/appkit/solid` with Solid or `@foreign-views/appkit` for plain TypeScript.

Set `title`, `width`, and `height` on `windowOptions`. Positive sizes use points. Optional `minWidth` and `minHeight` default to the initial dimensions. Set `appearance` to `"light"` or `"dark"`, and optionally set a numeric RGB `background`. Content extends behind the title bar. Reserve space for the window controls at the upper left. Set `trafficLights: "inset"` for the taller unified toolbar placement.

Use the [application menu bar](appkit.md#application-menus) on your root view for native commands and key equivalents. A `Menu` inside a SwiftUI layout creates a separate in-window menu.

## Native controls

The controls below come from `@foreign-views/swiftui/react` or `@foreign-views/swiftui/solid`. Both renderers share the [native component types](../packages/core/src/components.ts). The following snippets use React unless marked otherwise.

| Component | Purpose |
| --- | --- |
| `VStack`, `HStack`, `ZStack` | Vertical, horizontal, and layered layouts. Use `spacing` between stacked children, `align` for horizontal alignment, and `alignY` for vertical alignment. |
| `Spacer`, `Divider` | Flexible space and separators. Set `vertical` for a vertical rule. |
| `Text` | Strings and numbers. Use `digits` for monospaced digits and `numeric` for number transitions. For longer text, set `textAlign`, `lineLimit`, and `selectable`. Use `lineSpacing` to add leading or `lineHeight` for an exact height in points. |
| `Symbol` | An SF Symbol with `icon`, optional `symbolSize`, and `weight`. |
| `Image` | Supply base64 image data or a base64 image data URL in `source`. Set `fit` to `"fit"` or `"fill"`. Use local data and keep encoded input within 8 MiB. Set `accessible` to a VoiceOver label or omit it for decorative images. |
| `Button` | Text or icon button with `onPress`. Supply a descriptive `label` for icons. Supports plain, borderless, glass, and prominent styles. |
| `Action` | A plain native button with custom children in a horizontal stack. Supply `label` and `onPress`. |
| `Menu` | Native menu with `label` and optional `icon`. Children may be `Button`, `Divider`, or nested `Menu` elements. Set `selected` on a button for a checkmark. |
| `TextField` | Controlled string with `label`, `value`, `onChange`, and optional `onSubmit`. Set `multiline` for a text editor. |
| `Toggle`, `Slider` | A controlled boolean or number with a label. Slider values must be finite and in range. The default range is 0 through 1. |
| `LinearGradient`, `MeshGradient` | A linear strip of colors or a grid of points with one color per point. Mesh coordinates can be numbers or waves with `base`, `amplitude`, `frequency`, and optional `phase`. |
| `ScrollView` | Native vertical scrolling over a lazy stack. Set `lazy={false}` for eager layout. Change the `scrollToEnd` token to return to the bottom. |
| `List` | Keyed, fixed-height rows with viewport windowing and overscan. |

### Direct text bindings

To bind a view’s disabled state, selection or opacity, see [control bindings](bindings.md#bind-a-control).

For frequent readings, connect a stable source to a mounted `Text` in either renderer. The core subscribes to it and sends changed text, color, and opacity without rerendering the enclosing component.

```tsx
import { signal } from "@foreign-views/core";
import { Button, Text, VStack } from "@foreign-views/swiftui/react";

const level = signal(-82);
const display = level.map(dbm => ({
  text: dbm + " dBm",
  color: dbm < -95 ? 0xffbd58 : 0x7be2ce,
}));

export function Reading() {
  return <VStack>
    <Text bind={display} digits />
    <Button onPress={() => level.set(-101)}>Simulate a weak signal</Button>
  </VStack>;
}
```

This example shares the source across instances. For a source per component, use React’s `useMemo` or create it inside the Solid component. A binding can return a string, number, or object with `text`, optional `color`, and optional `opacity`. A bound label has no children. Omit any props the binding supplies.

Use `binding(getSnapshot, subscribe)` to adapt an external store with immutable snapshots. Pending updates flush during a renderer commit or on the next microtask. Wrap a synchronous group of changes in `batchBindings(() => { ... })` to flush at the end of the outermost batch. Both helpers are in [the core](../packages/core/src/bindings.ts). See [the bindings guide](bindings.md) for subscription lifetime and the external feed used in [Relay](../apps/relay/src/Catalog.tsx).

### Input and shortcuts

Assign `shortcut="cmd+n"`, `shortcut="cmd+shift+r"`, or `shortcut="space"` to a `Button` or `Action`. SwiftUI handles the keyboard equivalent on the control. To add a context menu, place one direct `<Menu variant="context" label="…">` inside an `Action`.

Change `TextField.focusToken` to a positive number to request focus or to zero to blur. A single-line field invokes `onSubmit` on Return. A multiline editor inserts a newline on Return, so provide an explicit submit button. [Mail](../apps/mail/src/App.tsx) demonstrates menus and keyboard shortcuts. [Siri](../apps/siri/src/App.tsx) uses `useHotState` to retain local conversations and drafts through edit-time remounts. Both apps use simulated data.

### Layout, materials, and motion

`fill` and `grow` request available width and height. Set padding with `insetX` or `leading` and `trailing`, plus `top` and `bottom`. Colors are RGB numbers such as `0x60e0f9`. Use `glass="capsule"` or a numeric corner radius for Liquid Glass. Use `material` for a sidebar, popover, header view, or under-window background. Set `backgroundOpacity` to adjust the fill independently of the children. Set `tail` to `"leading"` or `"trailing"` on a rounded message bubble.

```tsx
<HStack width={32} height={8} radius={4}
  background={active ? 0xadf5cf : 0x495067}
  offsetX={active ? 36 : 0}
  animation="snappy" duration={0.2} />
```

Keep the same view mounted and pass the animated property at both ends of a change. SwiftUI can interpolate size, color, opacity, corner radius, translation, scale, and rotation while respecting Reduce Motion. Use `offsetX` and `offsetY` in points, `rotation` in degrees, and `scaleEffect` as a factor. The `animation` values are `spring`, `snappy`, `easeIn`, `easeOut`, `easeInOut`, and `linear`. Set `duration` in seconds and `bounceAmount` between −1 and 1 for spring motion.

### Large lists

Import `Action`, `List`, `Spacer` and `Text` from `@foreign-views/swiftui/react` for this row.

```tsx
<List data={satellites} keyOf={s => s.id} rowHeight={39} fill grow>
  {s => <Action label={s.name} fill onPress={() => select(s.id)}>
    <Text>{s.name}</Text>
    <Spacer />
    <Text digits>{s.altitude} km</Text>
  </Action>}
</List>
```

Return one native root per item. The fixed height includes any gap. The React row function receives the item and its absolute index. The Solid row function receives accessors. Read `item().name` and `index()` so replacements and moves update the row with the same stable key.

SwiftUI reports the visible range. The renderer mounts a slice with extra rows on both sides. Rows leaving the slice unmount. Store durable state by ID in a parent or store. With `windowed={false}` the whole dataset stays mounted in the renderer and native model. SwiftUI still draws only a page of rows. [Relay](../apps/relay/src/Catalog.tsx) uses this mode to stress-test updates.

## Interactive web views

Run `bun run dev waveform` to edit [Waveform](../apps/waveform/src/App.tsx) or `bun run start waveform` to build and open its standalone app. SwiftUI renders the controls, React holds the cycle count and harmonic setting, and WebKit draws the SVG that Bun generates. The chart runs with page scripts disabled.

`WebView` embeds one local `WKWebView` in SwiftUI. Static markup is the default. Set `interactive` for trusted inline scripts. A string `payload` arrives as the detail of a `foreignViews` event. Send a string back using the page’s message handler.

```tsx
import { useState } from "react";
import { WebView } from "@foreign-views/swiftui/react";

const page = `
  <button id="inc">Increment</button>
  <script>
    const button = document.getElementById("inc")
    window.addEventListener("foreignViews", e => button.textContent = e.detail)
    button.onclick = () => window.webkit.messageHandlers.foreignViews.postMessage("increment")
  </script>
`;

function HybridCounter() {
  const [count, set] = useState(0);
  return <WebView html={page} height={70} interactive
    payload={"Count " + count}
    onMessage={value => { if (value === "increment") set(n => n+1); }} />;
}
```

Keep HTML stable and send state in `payload`. The bridge passes it as a WebKit argument. The document receives the latest value once ready. The coordinator uses nonpersistent storage, limits navigation to the local document, and accepts main-frame strings up to 65,536 UTF-8 bytes. Give the component trusted markup and validate messages in TypeScript. See [the web adapter](../packages/native/src/ForeignViewsNative/LocalWebView.swift) and [Lumen’s curve editor](../apps/lumen/src/curve.html).

## Metal surfaces

```tsx
import { MetalView } from "@foreign-views/metal/react";

const shader = `
fragment float4 fvFragment(FVVertex v [[stage_in]],
                           constant FVFrame &f [[buffer(0)]]) {
    return float4(v.uv, .5 + .5*sin(f.time + f.params[0]), 1.);
}
`;

export default function Gradient({ phase = 0, paused = false }) {
  return <MetalView shader={shader} uniforms={[phase]} paused={paused} fill grow
    onError={message => console.error(message)}
    onStats={(fps, time) => console.log(fps, time)} />;
}
```

The host supplies a full-screen triangle and compiles the fragment function with [the Metal prelude](../packages/native/src/ForeignViewsNative/MetalSurface.swift). The drawable is BGRA8Unorm. UV coordinates start at the top left.

| Resource | Binding |
| --- | --- |
| `FVFrame` | Fragment buffer 0 and optional point vertex buffer 0. Includes drawable size in pixels, elapsed seconds, delta, normalized pointer, frame number, uniform count, and the first 16 values. |
| `uniforms` | The complete Float32 array at fragment buffer 1. Read within `f.count`. The first 16 values also appear in `f.params`, zero-padded. |
| `texture` | Optional fragment texture 0 with `width`, `height`, and `pixels`. Supply one unsigned byte per pixel. Sample as normalized red. |
| `particles` | Optional point vertex buffer 1. Four Float32 values per point. Provide `fvPointVertex` and `fvPointFragment` for an alpha-blended point pass. |

Treat arrays as immutable and keep unchanged buffers stable. The native side replaces each resource separately and retains the previous pipeline on a shader compile error.

- `fps` requests a draw rate. `onStats` reports draw submissions per second and elapsed simulation time.
- `paused` redraws on demand while holding the clock and frame index fixed. `speed` scales elapsed time. Change `reset` to restart the clock and interaction.
- Read `f.pointer` directly to follow a drag in the shader. The optional `onDrag` callback receives normalized `x` and `y` plus relative `dx` and `dy`. `onDragEnd` receives the final `x` and `y` once on release.
- `orbitOffset` selects a pair of yaw and pitch slots in `f.params`. Change `interactionReset` to restore the pointer and camera without restarting playback.
- Increment `capture` to export one frame through a macOS save sheet. `onCapture` reports the saved filename. The initial render never opens a panel. `onError` receives shader diagnostics or an empty string after a successful compile.

See [native Metal interaction](metal.md) for Lumen and Relay.

## Test a view without a window

Import `mount` from [`@foreign-views/react/testing`](../packages/react/src/testing.ts) or [`@foreign-views/solid/testing`](../packages/solid/src/testing.ts). Both use [`@foreign-views/core/testing`](../packages/core/src/testing.ts) to capture the updates a window would receive. These tests cover view state, event handlers and bridge packets. Use a [window snapshot](#window-snapshots) to check native layout and drawing.

Save the [React counter](#react-counter) as `Counter.tsx` and this test as `Counter.test.tsx` in the repository root. Run `bun test ./Counter.test.tsx`.

```tsx
import { expect, test } from "bun:test";
import { mount } from "@foreign-views/react/testing";
import Counter from "./Counter";

test("pressing Add one changes just the label", () => {
  const app = mount(<Counter />);
  try {
    expect(app.labels()).toEqual(["0"]);
    app.send("Add one", "press");
    expect(app.labels()).toEqual(["1"]);
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    expect(app.errors).toEqual([]);
  } finally {
    app.unmount();
  }
});
```

For Solid, save the [Solid counter](#solid-counter) as `SolidCounter.tsx` and this test as `SolidCounter.test.ts`. Run `bun test ./SolidCounter.test.ts`. Compile the JSX first, then pass a function to `mount` so the component runs inside the Solid root.

```ts
import { expect, test } from "bun:test";
import { createComponent } from "@foreign-views/solid";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount } from "@foreign-views/solid/testing";

test("pressing Add one updates the Solid counter", async () => {
  const { app } = await compileSolid(import.meta.dir + "/SolidCounter.tsx");
  const ui = mount(() => createComponent(app.default, {}));
  try {
    expect(ui.labels()).toEqual(["0"]);
    ui.send("Add one", "press");
    expect(ui.labels()).toEqual(["1"]);
    expect(ui.errors).toEqual([]);
  } finally {
    ui.unmount();
  }
});
```

See the [shared binding test](../packages/core/tests/bindings.test.tsx) for both renderers in one test. Run `bun test ./apps/pulse/tests` to compare [Pulse in React and Solid](comparison.md).

### Replay time

Give a component an optional [`Clock`](../packages/core/src/clock.ts) and default it to `systemClock`. Both `clock.after(ms, task)` and `clock.every(ms, task)` return a cancellation function. Return that function from a React effect or pass it to Solid’s `onCleanup`. In tests, import `createTestClock` from the same renderer’s testing package as `mount` so callbacks finish their updates before the next timer runs.

```tsx
import { expect, test } from "bun:test";
import { createTestClock, mount } from "@foreign-views/react/testing";
import Pulse from "./apps/pulse/src/App";

test("wrap on the next sixteenth note", () => {
  const clock = createTestClock();
  const app = mount(<Pulse clock={clock} />);
  try {
    app.send("Tempo", "slider", 120);
    app.send("Jump to step 16", "press");
    app.send("Play", "press");
    clock.advanceBy(124);
    expect(app.control("Jump to step 16").sent.selected).toBe(true);
    clock.advanceBy(1);
    expect(app.control("Jump to step 1").sent.selected).toBe(true);
  } finally { app.unmount(); }
  expect(clock.pending).toBe(0);
});
```

The system clock schedules repeated work on a monotonic timeline. A 125 ms timer that first runs at 128 ms still targets 250 ms for its second callback. A delayed app runs once when it wakes and skips any further expired deadlines. Use a native animation or display link for frame timing.

The test clock starts at zero and advances synchronously. Callbacks scheduled for the same time run in registration order. `advanceTo(ms)` uses absolute time. Only tasks registered with this clock advance. System timers, promises, native display links and animations still follow their own schedules. Run `bun run check inspector` to exercise the real Pulse intervals in native windows.

## Window snapshots

Run `bun run snapshot pulse` to save `.build/snapshots/pulse.png` without presenting the app. To choose a location, run `bun run snapshot lumen path.png`. The optional `FOREIGN_VIEWS_SNAPSHOT_DELAY` value is in seconds.

The [snapshot helper](../tools/snapshot.ts) mounts the real view hierarchy offscreen. AppKit draws the content and window background into a bitmap. Each SDK Metal surface renders a copy of its current frame into a private texture. WebKit supplies its own image. PDFKit draws each visible page at its current position and zoom. The helper places those images in the view hierarchy for one drawing pass and removes them afterwards. The [pixel tests](../packages/native/Tests/ForeignViewsNativeTests/SnapshotTests.swift) check these layers. A failed preview never retries with a visible window.

This is a layout preview. It excludes system window chrome and shadows. Glass effects, focus rings, third-party layers and view controllers that load content only in `viewDidAppear` can differ. A logged-in macOS graphics session is still required. For a composited screenshot on a dedicated desktop, run `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run snapshot pulse`. That version deliberately activates the app and asks ScreenCaptureKit only for its own window. For an interactive export of just the Metal artwork, increment the view’s `capture` prop.

## Inspect and extend

Launch `bun run dev pulse --inspect` and run `bun run start inspector` in another terminal for the native viewer, or `bun run inspect watch` for the CLI. See [the Inspector guide](inspector.md) for the data shown and optional test actions.

Compose existing controls in TSX. To ship a missing API from your own Swift target, follow the [native modules guide](modules.md). To add a built-in SwiftUI primitive to the SDK, define its shared props and kind in [components.ts](../packages/core/src/components.ts), update [the schema](../packages/core/src/schema.ts) and export the component from SwiftUI’s [React](../packages/swiftui/src/react.ts) and [Solid](../packages/swiftui/src/solid.ts) entry points. Regenerate with `bun tools/cli/schema.ts` and `bun run catalog`, then extend the Swift renderer and event handling. Run `bun run check` and restart the development runner.

## Start an independent project

```sh
bun run create-app ../MyCounter --appkit
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev
```

Choose a new directory whose name starts with a letter and contains up to 80 letters, digits and hyphens. The [generator](../tools/create-app.ts) refuses an existing path. It writes source without installing anything. Choose `--react` or `--solid` to use JSX. The default AppKit project uses no JSX renderer or Babel.

The app exports a window configuration and a view from `src/App.ts` or `src/App.tsx`. Click **Add one** and edit the button title. The counter survives an edit through [development state](session.md). If you rename the button, update the [generated test](../tools/starters/starter.ts) as well. Run `bun run check` to type-check the app and mount it headlessly.

Close the development window, run `bun run build` and open `dist/MyCounter.app`. The local bundle is ad hoc signed for development. For a [custom module](modules.md) put `foreign-views.json` at the project root, list `./src/native` as a module and use `bun run modules`. Code in that module runs with the app’s permissions.

The project carries a source snapshot in `vendor/foreign-views`, including the MIT license, native runtime, build tools, common packages and selected renderer. Commit the snapshot and your own lockfile. No path back to the SDK checkout is required. SDK changes in the original repository do not propagate automatically. To adopt a newer version, generate a sibling project, review the changes to the vendor directory and manifests, and rerun the checks.

In the SDK checkout, `bun run check projects` [moves all three templates](../tools/check/release/projects.ts) out of their creation directories. It checks a button press, a real edit, and a second press in the same window. It verifies each standalone bundle’s signature and launches it after removing the temporary source project.

To add a native slider to the starter, try `bun run appkit NSSlider --props minValue,maxValue --bind doubleValue --emit`. The [AppKit discovery guide](modules.md#discover-appkit-controls) explains which props to expose, how to combine controls and how to regenerate the bindings.

### Try generated SwiftUI controls

```sh
bun run create-app ../Reading --swiftui
cd ../Reading
bun install --ignore-scripts
bun run check
bun run dev
```

Add `--react` or `--solid` on the first line for JSX. The plain TypeScript version uses the imperative API and requests a SwiftUI window. All three use the same [declaration](../tools/starters/reading-module.json) and bundle their own SDK. No handwritten Swift source is required in the app.

![The reading tracker with a gauge, page stepper and toggle](media/reading-window.jpg)

Use the Stepper to turn a page, turn on **Show pages left** or press Return to advance by ten. Click **Start over** to return to zero. The app remembers the page during a live edit. Closing the window ends the session. The [template](../tools/starters/reading.ts) includes a test for both page limits, the binding values and the gauge.

Run `bun run swiftui Stepper Gauge Toggle --emit` in the project to see the definitions on your Mac. The starter pins those initializer calls and adds [ordered modifiers](modules.md#apply-swiftui-modifiers-in-order) for the gauge style, stepper help and native switch. It uses the switch title again as the accessibility label. App creation itself needs no SDK scan. Edit the declarations in `src/native/module.json` and run `bun run modules` to regenerate the TypeScript bindings. Restart the app to rebuild the linked Swift implementation. See [discovery and the offline catalog](modules.md#discover-swiftui-controls).

In the SDK checkout, `bun run check projects --swiftui` checks each project after moving it to a new path. It regenerates bindings, runs the app tests, changes a button label in a running window, checks the retained page, verifies the local signature and launches the app after deleting the temporary project.
