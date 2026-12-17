# Ship a native control without changing Foreign Views

A native module adds SwiftUI views, AppKit views or controllers, or [async Swift services](#call-a-swift-service) to a specific application. [Scope](../apps/scope) uses [a SwiftUI popover](../apps/scope/src/native/PlaybackRate.swift) to control playback and [an AppKit color well](../apps/scope/src/native/GridInk.swift) to color its grid. Both are compiled from source in the app directory. Logbook and other apps keep using the stock host.

Use [an AppKit control declaration](#generate-an-appkit-control) for a simple NSControl or an [initializer](#generate-a-swiftui-initializer) when the desired SwiftUI view takes ordinary values, bindings, actions or content. Use a [Swift implementation](#build-a-new-module) when you need custom behavior, framework-specific types or direct access to native state.

## Discover AppKit controls

Run `bun run appkit` in the SDK checkout or a generated project. Pick a class, inspect its writable properties and select the ones you want to expose.

```sh
bun run appkit NSSlider
bun run appkit NSSlider --json
bun run appkit --html > AppKit.html
bun run appkit NSSlider --props minValue,maxValue,isContinuous --bind doubleValue --emit
bun run appkit NSSwitch --bind state --emit
bun run appkit NSButton --props title --press --emit
```

Open `AppKit.html` in a browser. Search by class or property, filter setters by name or declaring class, and select the properties to expose. Move them into order, then choose the event to receive. The page keeps each selection while you switch controls. Choose a tab for a module preview or a typed factory or component. Each example accepts initial values from your app.

The catalog runs offline. The scanner checked each setter individually. Copy the command to compile the full combination against the SDK on your build machine before saving the result. For a smaller catalog, run `bun run appkit NSSlider --html > Slider.html`.

`--props` sets the assignment order. `--bind` appends the property if needed and routes its current value to `onChange`. Use `--press` for an `onPress` event without a value. Omit both for a display. Each `--emit` command prints one complete module after Swift checks the selected combination. A failed command leaves stdout empty.

Copy the first export into a new `src/native/module.json` in your starter project. To add another control, merge its entry into `views`. Give different versions of the same control distinct `type` and `name` values. Add `{"modules":["./src/native"]}` to `foreign-views.json`, run `bun run modules` and restart the host. The slider export provides `SystemNSSliderView` in plain TypeScript and `SystemNSSlider` for `nativeComponent` in JSX. The [example below](#generate-an-appkit-control) renames the control and value.

The [scanner](../tools/cli/appkit/properties.ts) follows public subclasses up to `NSControl`, uses the most specific declaration and includes each field’s owner. `--json` lists the properties it skipped and why. The [Swift check](../tools/cli/appkit/compiler.ts) tests `init(frame:)` and the generated property reads and writes for a macOS 26 target. SDKs 27.2 and 27.3 each accepted **479 combinations across 25 of 26 classes** on this Mac. A property inherited by five classes counts five times.

Compilation cannot tell you which values a control accepts at runtime or when it sends its action. For instance, set a slider’s limits before its value. In the SDK checkout, `bun run check appkit` [compares the offline output](../tools/check/native/appkit-samples.ts) with CLI declarations at two window widths and type-checks every single-property example. It also mounts the seven presets in all three renderers. Finally, it [builds a separate app](../tools/check/native/appkit.ts), removes the source and exercises the exported slider, switch, button and readout in the relocated binary.

## Generate an AppKit control

Use a `control` declaration for an AppKit `NSControl` subclass that supports `init(frame:)`, ordinary writable scalar properties and target-action. The following is a complete `src/native/module.json`.

```json
{
  "module": "Mixer",
  "views": [{
    "type": "Gain", "kind": "appkit", "name": "mixer.gain@1",
    "props": { "minValue": "number", "maxValue": "number", "level": "number" },
    "events": { "onChange": "number" },
    "bindings": { "level": "onChange" },
    "control": {
      "type": "NSSlider",
      "properties": ["minValue", "maxValue", { "property": "doubleValue", "value": "level" }]
    }
  }]
}
```

In a [plain TypeScript project](sdk.md#start-an-independent-project), put `{"modules":["./src/native"]}` in `foreign-views.json` next to `package.json`. Run `bun run modules`, put this in `src/App.ts` and run `bun run dev`.

```ts
import { column, NSTextField } from "@foreign-views/appkit";
import { GainView, requiredViews } from "./foreign-views.generated";

export const windowOptions = { title: "Mixer", width: 380, height: 180, requires: requiredViews };

export default function App() {
  const label = new NSTextField({ text: "25%" });
  const slider = new GainView({
    minValue: 0, maxValue: 100, level: 25, layout: { accessible: "Gain", width: 220 },
    onChange(value) {
      slider.set({ level: value });
      label.stringValue = Math.round(value) + "%";
    },
  });
  return column([slider, label], { align: "center", spacing: 12, padding: 44 });
}
```

Use `nativeComponent(Gain)` in React or Solid. The [generator](../packages/core/src/control-generator.ts) assigns the listed properties in order, only when their values differ. Simple names such as `minValue` use the same prop name in TypeScript. The last entry maps the TypeScript prop `level` to the Swift property `doubleValue`. Set the range before the value. The Swift compiler checks the property types and the initializer.

Choose one `bindings` pair to receive the current value from target-action. The control updates locally. An older reply from TypeScript cannot overwrite a pending native edit. A handler can accept or correct the latest edit by changing the prop. With no update the controlled value returns to its previous setting. Alternatively declare one `void` event and set `"action": "onPress"` inside `control` for a push button. Read-only displays can omit both. The [fixture](../packages/core/tests/fixtures/controls/module.json) includes a switch whose on/off state maps to a boolean.

This shorthand covers up to 64 required scalar properties. Use `layout` for visibility, disabled state, accessibility and dimensions. Set `minimumMacOS` inside `control` for newer classes. AppKit may impose additional value constraints or require a particular configuration. For delegates, continuous text editing, custom validation, data sources and non-scalar values, [implement a Swift module](#build-a-new-module).

Run `bun run check controls` in the SDK checkout to drive 68 slider actions, a switch and a reset. The [test](../tools/check/native/controls.ts) checks AppKit objects and displayed values under both AppKit and SwiftUI parents. The [packet test](../packages/native/Tests/ForeignViewsNativeTests/ControlBindingTests.swift) exercises late responses, rejected transactions and teardown separately.

## Discover SwiftUI controls

Run these commands in either the SDK checkout or a new project created with `bun run create-app`.

```sh
bun run swiftui
bun run swiftui Toggle
bun run swiftui Stepper Gauge --emit
bun run swiftui --json > controls.json
bun run swiftui --html > SwiftUI.html
```

The first command lists controls. The second gives each checked call an ID and shows the TypeScript fields it needs. Choose a particular overload shape with `bun run swiftui Toggle --form <id> --emit`. Without an ID, the command selects the shortest checked form of each control, then checks the entire generated module again. Failing commands leave stdout empty.

Copy the emitted JSON into a **new** `src/native/module.json` and add `{"modules":["./src/native"]}` to `foreign-views.json`. In an existing module, merge the desired entries under `views`. Start with one call per control. When using several forms of the same control, give each a distinct `type` and versioned `name`. Run `bun run modules` in your generated project, or `bun run modules Preferences` for the app below, and restart the host. The generated file exports a definition such as `SystemGauge` for JSX and a class such as `SystemGaugeView` for plain TypeScript.

The HTML file is a standalone, searchable catalog. Switch among TypeScript, React, Solid and the module JSON. Search by field or control name and select the initializer you want. The examples use placeholder values. You supply any application resources and the surrounding SwiftUI context. The [verification command](../tools/check/native/swiftui.ts) compiles every example, compares its headless mount and binding updates, then checks the exported declarations in [WebKit](../tools/check/native/VerifyCatalog.swift) at narrow and wide widths.

### What the count means

The [scanner](../tools/cli/swiftui/signatures.ts) reads public SwiftUI and SwiftUICore symbol graphs from the installed macOS SDK. It counts top-level public structs with an explicit View conformance in the graphs. It tries the required arguments and a second form with supported defaults. It specializes some generics to concrete scalar types. Several overloads may yield the same call. A single initializer may yield several calls.

The [Swift check](../tools/cli/swiftui/compiler.ts) compiles the real module contract, then type-checks the generated Swift with warnings treated as errors for a macOS 26 target. The scan removes its temporary files when it finishes. On this Mac, SDKs 27.2 and 27.3 each listed 120 view structs, 701 initializer symbols and **151 checked calls across 64 structs**. Run `bun run check swiftui` in the SDK checkout to exercise selection, rejected labels and combined output. Your results depend on the installed SDK.

These numbers measure which signatures compile. They say nothing about modifier coverage, usable values or required parent views. A label that expects a string, a child slot and an event all behave differently. A view that requires a specific environment still needs that environment. For another value type, [add a conversion](#convert-a-field-to-a-native-type). For a delegate or custom lifecycle, [supply your own Swift implementation](#build-a-new-module).

## Generate a SwiftUI initializer

Create `apps/Preferences/foreign-views.json` containing `{"modules":["./native"]}`. Put this declaration in `apps/Preferences/native/module.json`.

```json
{
  "module": "Preferences",
  "views": [{
    "name": "prefs.notifications@1",
    "type": "Notifications",
    "kind": "swiftui",
    "props": { "enabled": "boolean" },
    "events": { "onChange": "boolean" },
    "bindings": { "enabled": "onChange" },
    "slots": ["caption"],
    "initializer": {
      "type": "Toggle",
      "arguments": [
        { "label": "isOn", "binding": "enabled" },
        { "label": "label", "slot": "caption" }
      ]
    }
  }]
}
```

The TypeScript name is `Notifications`. The Apple type is `SwiftUI.Toggle`. The generator emits the equivalent of `SwiftUI.Toggle(isOn: bindings.enabled, label: { slots.caption })`. Swift resolves the overload and generic types at build time. A module containing only generated initializers can omit `sources`. Leave out empty `props` or `events` as well.

Put the following in `apps/Preferences/App.ts`.

```ts
import { Text, VStack } from "@foreign-views/swiftui";
import { NotificationsView, requiredViews } from "./foreign-views.generated";

export const windowOptions = {
  title: "Preferences", width: 340, height: 200,
  host: "swiftui" as const, requires: requiredViews,
};

export default function App() {
  const state = new Text("Off");
  const toggle = new NotificationsView({
    enabled: false,
    onChange(enabled) {
      toggle.set({ enabled });
      state.setText(enabled ? "On" : "Off");
    },
  }, { caption: new Text("Notifications") });
  return new VStack([toggle, state], { spacing: 12 });
}
```

```sh
bun run modules Preferences
bun run dev Preferences
```

For JSX, import `nativeComponent` from the renderer and `Text` from the matching [SwiftUI entry point](sdk.md#choose-an-import). Wrap the generated `Notifications` definition once, then pass `enabled`, `onChange` and `slots={{caption: <Text>Notifications</Text>}}`. Compare the [three implementations](../tools/check/native/initializers.ts).

### Map arguments in declaration order

Use the argument label from the Swift call or `_` for an unlabeled argument. The generator accepts up to 64 arguments. Each takes one of the following fields. Use every declared field in the initializer or its modifiers. Each binding, slot and unbound event has one use. A modifier may read a scalar prop again.

| Argument | Supplied by | Swift expression |
| --- | --- | --- |
| `{"label":"_", "value":"text"}` | Scalar prop, optionally nullable in Swift via `?` | `options.text` |
| `{"label":"isOn", "binding":"enabled"}` | [A required scalar with an edit event](#two-way-swiftui-bindings) | `isOn: bindings.enabled` |
| `{"label":"action", "action":"onReset"}` | A `void` event | `action: { events.onReset() }` |
| `{"label":"label", "slot":"caption"}` | [A named view](#named-swiftui-slots) | `label: { slots.caption }` |

Set `"minimumMacOS": "27.0"` inside `initializer` for an API introduced after macOS 26. The factory and registry call both carry availability guards. Compilation still requires an SDK containing the named API. On an older OS, a required control fails the window preflight. To make it optional, omit that definition from `requires`, then call `supportsNativeView(Notifications, nativeCapabilities())` in your app builder and render a fallback when it returns false. These helpers come from `@foreign-views/core`.

### Apply SwiftUI modifiers in order

Add `modifiers` beside `arguments` in the initializer. This example turns the notification toggle into a small teal switch and supplies a help string.

```json
{
  "type": "Toggle",
  "arguments": [
    { "label": "isOn", "binding": "enabled" },
    { "label": "label", "slot": "caption" }
  ],
  "modifiers": [
    { "name": "toggleStyle", "arguments": [{ "label": "_", "member": "switch" }] },
    { "name": "controlSize", "arguments": [{ "label": "_", "member": "small" }] },
    { "name": "tint", "arguments": [{ "label": "_", "member": "teal" }] },
    { "name": "accessibilityElement", "arguments": [{ "label": "children", "member": "combine" }] },
    { "name": "help", "arguments": [{ "label": "_", "literal": "Send an alert for new messages" }] }
  ]
}
```

Swift sees `.toggleStyle(.switch).controlSize(.small).tint(.teal).accessibilityElement(children: .combine).help("Send an alert for new messages")`. The [generator](../packages/core/src/swiftui-generator.ts) preserves the order, including repeated calls. Padding before a background affects the area that receives the background. Padding after it adds space outside. Changing the order changes the interface fingerprint. Regenerate bindings and rebuild after editing the declaration.

Each modifier takes up to eight arguments. A chain can have up to 16 calls. A zero-argument modifier such as `monospacedDigit` uses `"arguments": []`. Use the same four field references as above or one of the following constants.

- `member` selects a single static member such as `switch`. Swift infers the type from the argument.
- `literal` accepts a boolean, a finite number within the safe integer range or a string of at most 1,024 UTF-16 units. Swift interpolation markers stay literal.

To change a modifier as the app runs, declare a prop such as `"locked": "boolean"` and add `{"name":"disabled","arguments":[{"label":"_","value":"locked"}]}`. Setting `locked` updates the SwiftUI view. Use a named slot for a view builder or a void event for an action. [Tests](../packages/core/tests/initializers.test.ts) cover ordering, repeated scalar reads and field validation.

The Swift compiler checks actual availability, argument order and generic constraints. For range expressions, custom Swift types, delegates, closures with parameters, collections or native resources, use a Swift implementation. There is no raw code field in the manifest.

`bun run check initializers` compiles [six definitions](../packages/core/tests/fixtures/initializers/module.json). It changes a button’s disabled state, activates Toggle and Button through their native accessibility actions and checks the label in a DisclosureGroup. A test-only SwiftUI environment makes the controls accessible inside each test window. It also verifies a simulated future OS requirement and rejection of incorrect labels, styles and types. Three additional [reading trackers](sdk.md#try-generated-swiftui-controls) drive the AppKit stepper action, read the gauge and use the native toggle and reset actions.

## Run the working module

```sh
bun run modules scope
bun run dev scope
```

Click **1×**, change the rate, then click the color well beside **Grid**. Run `bun run start scope` for a standalone build. To exercise the standalone path for a project outside the demo catalog, use `bun run build --project apps/scope`. It writes `.build/apps/scope.app`. Add `--solid` for a Solid entry and `--open` to launch. The project directory supplies the bundle name and must start with a letter and contain just letters, digits and hyphens. The build looks for `src/main.ts` first, then `main.ts` in the project root.

## Build a new module

Create `apps/BadgeLab` in this checkout. This standalone example keeps all TypeScript files at the project root. App authors can also point at a trusted directory inside a local package.

### 1. Choose the source directories

Create `foreign-views.json` beside `App.ts`. Module directories resolve relative to the manifest.

```json
{ "modules": ["./native"] }
```

In `native/module.json`, give the Swift target a distinct name, list the Swift files and describe each component.

```json
{
  "module": "BadgeControls",
  "sources": ["Badge.swift"],
  "views": [{
    "name": "studio.badge@1",
    "type": "Badge",
    "kind": "swiftui",
    "props": { "title": "string" },
    "events": { "onClear": "void" },
    "children": true
  }]
}
```

Names end with a major version. A property can be a `string`, `boolean`, finite `number`, safe `integer`, [record or array](#records-and-arrays). Add `?` to make it optional. Events carry one of those values or `void`. Use `binary: true` on an AppKit module for a separate optional byte buffer. The generator validates identifiers and only accepts explicitly listed Swift filenames in the module folder.

### 2. Write the missing SwiftUI behavior

Create `native/Badge.swift`. The generated options and events compile in the same SwiftPM target as this file. The body has normal SwiftUI state, environment and layout. A wrapper can apply a new Apple modifier directly to `children`.

```swift
import ForeignViewsModules
import SwiftUI

struct Badge: View {
    let options: BadgeOptions
    let events: BadgeEvents
    let children: NativeChildren

    var body: some View {
        GroupBox(options.title) {
            HStack {
                children
                Button("Clear") { events.onClear() }
            }.padding()
        }
    }
}
```

Omit the `children` field for a leaf. For a custom layout, `children.items` exposes individually identifiable items with SwiftUI content. Within a SwiftUI parent the module participates directly in that parent's environment. Only an AppKit parent creates an NSHostingView for a SwiftUI subtree.

### 3. Call the generated view from TypeScript

Create `App.ts` beside the manifest.

```ts
import { column } from "@foreign-views/appkit";
import { Text } from "@foreign-views/swiftui";
import { BadgeView, requiredViews } from "./foreign-views.generated";

export const windowOptions = {
  title: "BadgeLab", width: 360, height: 200, requires: requiredViews,
};

export default function App() {
  const label = new Text("12 items");
  const badge = new BadgeView({
    title: "Inbox", onClear: () => label.setText("Empty"),
  }, [label]);
  return column([badge], { padding: 38 });
}
```

Create `main.ts` for the standalone build.

```ts
import { runApp } from "@foreign-views/appkit";
import App, { windowOptions } from "./App";
runApp(windowOptions, App);
```

Generate the bindings and open the app.

```sh
bun run modules BadgeLab
bun run dev BadgeLab
bun run build --project apps/BadgeLab --open
```

Commit `foreign-views.generated.ts` with the manifest and Swift files. Regenerate after a manifest change and restart after a Swift change. `bun run modules --check` fails on stale bindings. The standalone bundle contains the linked library. Its loader ignores the development library override.

### Use JSX instead

The generated `Badge` definition is the same for all renderers. Use `nativeComponent` to make it available in JSX and SwiftUI’s `Text` to render its child.

```tsx
import { nativeComponent } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
import { Badge } from "./foreign-views.generated";

const NativeBadge = nativeComponent(Badge);

export function Inbox({ clear }: { clear: () => void }) {
  return <NativeBadge title="Inbox" onClear={clear}><Text>12 items</Text></NativeBadge>;
}
```

## Named SwiftUI slots

Use slots when Swift needs to place content in different parts of its body. [Scope](../apps/scope/src/App.ts) supplies a speed indicator for a button and a heading for its popover. The [manifest](../apps/scope/src/native/module.json) uses `"slots": ["label", "heading"]` in place of `children`.

The generator creates `PlaybackRateSlots` on both sides. Each Swift field contains an `AnyView` in the surrounding SwiftUI environment. The [Swift implementation](../apps/scope/src/native/PlaybackRate.swift) reads `slots.label` in the button and `slots.heading` in the popover.

```ts
import { Text } from "@foreign-views/swiftui";
import { PlaybackRateView } from "./foreign-views.generated";

const label = new Text("1×");
const rate = new PlaybackRateView({
  speed: 1,
  onRate(speed) {
    rate.set({ speed });
    label.setText(speed + "×");
  },
}, { heading: new Text("Playback speed"), label });

rate.setSlot("heading", new Text("Choose speed"));
```

The same definition accepts JSX from either renderer. For Solid, import `nativeComponent` from `@foreign-views/solid` and `Text` from `@foreign-views/swiftui/solid`.

```tsx
import { nativeComponent } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
import { PlaybackRate } from "./foreign-views.generated";

const Rate = nativeComponent(PlaybackRate);
export function Speed(props: { value: number; change: (next: number) => void }) {
  return <Rate speed={props.value} onRate={props.change} slots={{
    heading: <Text>Playback speed</Text>,
    label: <Text>{props.value}×</Text>,
  }} />;
}
```

Declare 1–64 unique names beginning with a lowercase letter. Supply every key once. Names are checked before rendering, and object key order does not matter. A native group keeps each slot separate even when a fragment holds several children or a conditional hides them all. For empty content in JSX pass an empty fragment. In plain TypeScript wrap several views in a stack. The group itself adds no layout container or hosting view. Changing declared names or order changes the compiled contract.

Run `bun run check modules` to build [the probe](../packages/core/tests/fixtures/native), exercise each renderer and check rejection by a host missing the extension.

## Two-way SwiftUI bindings

A SwiftUI slider needs to read its latest value synchronously while the user drags. The control in [Scope](../apps/scope/src/native/PlaybackRate.swift) uses this declaration in `module.json`.

```json
{
  "type": "PlaybackRate",
  "name": "scope.playback-rate@3",
  "kind": "swiftui",
  "props": { "speed": "number" },
  "events": { "onRate": "number" },
  "bindings": { "speed": "onRate" },
  "slots": ["label", "heading"]
}
```

After regenerating, declare `let bindings: PlaybackRateBindings` immediately after `events` in Swift. The generated type gives you a normal `Binding<Double>`.

```swift
Slider(value: bindings.speed, in: 0.25...2, step: 0.05)
Button("Normal speed") { bindings.speed.wrappedValue = 1 }
```

The [TypeScript owner](../apps/scope/src/App.ts) accepts the edit by setting the prop in its event handler. In JSX, update the corresponding state or signal. You can clamp the value or decline an edit by leaving the prop unchanged. The worker acknowledges all three outcomes. To run an asynchronous lookup, update the controlled value first and call `edit.isCurrent()` before using the result.

```ts
onRate(value, edit) {
  const speed = Math.round(value * 100) / 100;
  rate.set({ speed });
  loadPreview(speed).then(preview => {
    if (edit.isCurrent()) showPreview(preview);
  });
}
```

Each pair has its own edit number. If an older acknowledgement arrives during a drag, the newer native value survives. A correction for another field in that packet still applies. Removing the view invalidates its edits and disables writes through old Swift bindings. The revision counts edits made by the native control. If your app starts a separate asynchronous operation when it sets the prop programmatically, also guard that operation with your own request ID.

Declare up to 64 pairs per SwiftUI view. Each must match a required scalar prop with a distinct event of the same type. The generated binding emits that event automatically. Ordinary events remain available through `events`. The snapshot `revision` convention below is separate and cannot be combined with these bindings on the same component. [ProbeAdjust](../packages/core/tests/fixtures/native/ProbeAdjust.swift) shows independent integer and Boolean bindings in one view.

For a burst of edits, handle each write with the generated event in TypeScript. SwiftUI can suppress repeated `onChange` callbacks in one frame. If the view needs to know when both fields have been acknowledged, observe that Boolean condition. The fixture writes a level, flips a toggle and writes a second level in one turn. The worker sees all three edits in order and clamps the last level from 4 to 3. The view checks both native bindings after the final reply. Run `bun run check modules --binding-rounds 12` to repeat this check in 12 fresh windows per adapter.

## Bind dates and colors

These controls use the same two numbers in plain TypeScript, React and Solid. Run each command separately to see its declaration. The [combined manifest](../packages/core/tests/fixtures/pickers/module.json) exports all four together, with no project Swift files.

```sh
bun run swiftui DatePicker ColorPicker --emit
bun run appkit NSDatePicker --bind dateValue --emit
bun run appkit NSColorWell --bind color --emit
```

| TypeScript value | SwiftUI field | AppKit field | Conversion |
| --- | --- | --- | --- |
| `Date.UTC(2026, 5, 21, 16, 30)` | `DatePicker.selection` | `NSDatePicker.dateValue` | `UnixMilliseconds` |
| `0x186d67ff` | `ColorPicker.selection` | `NSColorWell.color` | `SwiftUIColorRGBA8` or `AppKitColorRGBA8` |

For the first pair, keep a single instant in integer milliseconds since the Unix epoch. The range covers Gregorian years 1 through 9999 in UTC. Native edits round to the nearest millisecond. The picker uses the system calendar and time zone for display. A day without a time zone needs a separate representation.

For the second pair, use an unsigned integer from 0 to `0xffffffff`, in `0xRRGGBBAA` order. The final byte controls opacity. If you assemble the number with bitwise operators, use `>>> 0` to keep the result unsigned. The [conversions](../packages/native/src/ForeignViewsModules/SystemValues.swift) resolve a solid color, clip to sRGB and round each channel to 8 bits. Patterns without a solid color are rejected. A dynamic appearance or wide-gamut color needs a custom adapter.

Handle `onChange` by setting the new number on both controls or storing it in shared state. Run `bun run check pickers` in the checkout. The [live test](../tools/check/native/pickers.ts) edits each native control and checks that both copies and the TypeScript app agree, including a partially transparent color.

## Convert a field to a native type

The same value can have different representations in TypeScript and Swift. For example, keep volume as a percentage from 0 through 100 in the app and use a normalized `Double` on each native slider.

Put [Percent.swift](../packages/core/tests/fixtures/adapters/Percent.swift) in the module’s `sources`. It implements [NativeValueAdapter](../packages/native/src/ForeignViewsModules/NativeValues.swift).

```swift
import ForeignViewsModules

enum Percent: NativeValueAdapter {
    static func accepts(_ value: Int) -> Bool { (0...100).contains(value) }
    static func decode(_ value: Int) -> Double { Double(value) / 100 }
    static func encode(_ value: Double) -> Int? {
        guard (0...1).contains(value) else { return nil }
        return Int((value * 100).rounded())
    }
}
```

Add `"adapters": { "gain": "Percent" }` alongside `props` in the view declaration. The [complete manifest](../packages/core/tests/fixtures/adapters/module.json) uses that type with an AppKit slider, a SwiftUI slider and a SwiftUI opacity modifier. The app still sets `gain: 67` and receives integers in `onChange`.

The Swift compiler checks both sides of the conversion. `accepts` is a pure check that runs before any view changes. Its default accepts every valid scalar. `decode` runs on the main actor and must handle every accepted value. `encode` runs on a native edit. Returning `nil` rejects the edit. Invalid or unencodable events never advance the field’s revision. An AppKit control reads the accepted value back immediately, including any rounding.

Use an adapter on a required scalar of a generated initializer or control. An adapter name is a Swift type defined in the same module or exported by ForeignViewsModules. Only the scalar crosses the bridge. AppKit’s on/off state, min and max, step increment and tick count keep their built-in validation. Use a Swift implementation to customize those or to coordinate several fields.

Run `bun run check initializers` to compile the example and a deliberately mismatched variant. [Native tests](../packages/native/Tests/ForeignViewsNativeTests/NativeValueTests.swift) cover rounding, invalid edits, late acknowledgements, escaped event size and view removal.

## AppKit lifecycle

[Mail’s message list](mail-table.md) uses this API for a real data source, including native selection, keyboard input and recycled cells.

For `kind: "appkit"`, implement [NativeComponent](../packages/native/src/ForeignViewsModules/NativeComponent.swift). Set `typealias Options = YourTypeOptions`, initialize `YourTypeEvents(context: context)` and expose the retained NSView. The host owns each instance from mount through teardown.

1. During validation, `prepare(_:data:previous:)` converts options and bytes into a state value. Keep this function pure. A later command in the same packet can still fail. The default accepts plain options with no buffer.
2. After validation, the main actor creates the instance, calls `update` and passes children to `setChildren` when supported. Container classes must declare `static var acceptsChildren: Bool { true }` and provide their own layout.
3. Native code answers synchronous layout, drawing and data-source requests. Events queue work for Bun. A context becomes inactive on removal. A removed control cannot dispatch to its replacement.
4. `dismantle()` should disconnect delegates, cancel tasks and stop any timers. Native object addresses never enter the TypeScript tree.

## Bring an NSViewController

Use `"kind": "controller"` for a leaf that needs AppKit controller lifecycle, its own responder or an existing document viewer. Implement `NativeControllerComponent`. Return the same controller for the life of the component. Implement `loadView()` on the controller or supply its view in the initializer. The generated options, events, binary input and [commands](#native-commands) work exactly as for an AppKit view.

For example, a manifest with type `SearchPanel`, string prop `hint` and no events can use this file.

```swift
import AppKit
import ForeignViewsModules

@MainActor final class SearchPanel: NativeControllerComponent {
    typealias Options = SearchPanelOptions
    let controller = NSViewController()
    private let field = NSSearchField()

    init(context: NativeContext) { controller.view = field }
    func update(_ options: Options) { field.placeholderString = options.hint }
}
```

The window or a SwiftUI island adds the child before installing its view. An AppKit stack inherits that owner, even when the controller arrives later. SwiftUI controls the [outer frame of a representable](https://developer.apple.com/documentation/swiftui/nsviewcontrollerrepresentable). Leave the outer layout to the host and manage internal children in the controller. There are no TypeScript child slots on this kind of leaf. A parent may temporarily hide a view. Use appearance callbacks for visible work and `dismantle()` for final cleanup after removal.

The [meter](../packages/core/tests/fixtures/native/ProbeMeter.swift) waits until `viewDidAppear` to invoke a native shortcut. [Tests](../packages/native/Tests/ForeignViewsNativeTests/ControllerTests.swift) exercise insertion, responder order and removal under four host arrangements.

## Tie an event to a snapshot

When a native data source can outlive a search, send stable item IDs back to TypeScript. Add a required `revision` property of type `integer`. The generated Swift event methods then accept a `revision:` argument. Start at 1 and advance the revision when the set or order of items changes. Call `events.onSelect(id, revision: options.revision)` with the revision of the source the user interacted with. The worker ignores the event if a newer snapshot has replaced it. Omitting the argument uses 0 and skips the comparison.

## Records and arrays

Run `bun run dev tidepool`. Drag across the chart, click a high or low tide, change the unit or choose a fictional harbor. You can also switch harbors with ⌘1–3 and jump to the four turns with ⌥⌘1–4. The demo uses simulated data.

![A Swift Chart with the selected wave height in the TypeScript readout](media/tidepool-window.jpg)

[TypeScript](../apps/tidepool/src/App.ts) supplies 97 quarter-hour samples, an AppKit unit switch, a readout and the four buttons along the bottom. [Swift Charts](../apps/tidepool/src/native/TidePlot.swift) owns the selection and returns a `Cursor` record containing the sample and direction. The [test](../apps/tidepool/tests/App.test.ts) visits every sample and checks that only the readout changes. The event carries the current chart revision so switching harbors invalidates a late cursor update.

Give each view its own named types. A chart, map or meter can accept structured data and report a selection in the same vocabulary. This is part of a view declaration in [the meter fixture](../packages/core/tests/fixtures/native/module.json).

```json
{
  "records": {
    "Scale": { "gain": "number", "label": "string?", "ticks": "integer[]" },
    "Request": { "index": "integer", "tags": "string[]?" },
    "Report": { "reading": "number", "request": "Request", "scale": "Scale" }
  },
  "props": { "limit": "integer", "scales": "Scale[]" },
  "commands": { "measure": "Request" },
  "events": { "onReport": "Report[]" }
}
```

For a view named `ProbeMeter`, the generator exports `ProbeMeterScale`, `ProbeMeterRequest` and `ProbeMeterReport` in TypeScript. Swift gets three `Codable`, `Equatable`, `Sendable` structs with the same names. Event handlers and command arguments infer their types.

```ts
const meter = new ProbeMeterView({
  limit: 10,
  scales: [{ gain: 1.25, label: "dB", ticks: [0, 5, 10] }],
  onReady() { meter.command("measure", { index: 0 }); },
  onReport([report]) { console.log(report.reading, report.scale.label); },
});
```

- Start a record name with an uppercase letter and field names with lowercase letters. Use `T[]` for arrays, `T?` for optional fields and `T[]?` for optional arrays. Omit an absent field. Array entries are required. Only properties and record fields can be optional.
- Types can refer to other declared records up to eight levels deep. Cycles are rejected. Each view can declare 64 records of 64 fields each. Type names and fields are sorted before computing the interface fingerprint.
- Each array holds at most 4,096 entries. A payload can have at most 65,536 values counting arrays, records and their contents. Configuration and events use up to 4 MiB of UTF-8 JSON. Commands have the smaller limit below. The TypeScript encoder rejects unknown fields and reports the path to malformed data. Generated Swift decoders validate nested values before use.
- Changing one field resends the configuration. Use a retained control with commands or a separate binary buffer for large, frequently changing datasets. The [paged table](appkit.md#paging-on-demand) demonstrates a bounded working set.

## Native commands

Use a property for persistent state like a meter’s limit. Use a command for one request to the mounted control. For example, two increments by 3 should both run. In an AppKit component's manifest, declare `"commands": { "increment": "integer", "reset": "void" }`. The generator creates an enum, including its decoder. Implement the cases in the same class as `update`.

For a declared module, keep `NativeComponent` or `NativeControllerComponent` on the class. The generator adds [NativeCommandComponent](../packages/native/src/ForeignViewsModules/NativeComponent.swift) in an extension when the manifest includes `commands`. Adding it twice causes a redundant conformance error. Swift infers the command type from the `perform` parameter. An explicit `typealias Command = ProbeMeterCommand` also works.

When registering a control by hand, declare `: NativeComponent, NativeCommandComponent` on a view class or `: NativeControllerComponent, NativeCommandComponent` on a controller. The added protocol supplies the handler that forwards commands to `perform`.

```swift
func perform(_ command: ProbeMeterCommand) {
    switch command {
    case let .increment(amount):
        meter.doubleValue = max(0, min(meter.maxValue, meter.doubleValue + Double(amount)))
    case .reset:
        meter.doubleValue = 0
    }
    events.onLevel(meter.integerValue)
}
```

After mounting, call the generated TypeScript view directly. In React and Solid, wrap the definition with `nativeComponent` and pass a ref of type `NativeHandle<typeof ProbeMeter>` from `@foreign-views/core`. Read `ref.current` in React. A Solid JSX ref variable holds the handle itself. A button handler or an event from the mounted control is a good place to use it.

```ts
meter.command("increment", 3);
meter.command("increment", 3);
meter.command("reset");
meter.command("increment", 7);
```

- A command takes one scalar, record or array. A `void` command takes no argument. Each encoded request is capped at 64 KiB. Use binary data for larger state.
- Calls are queued in order. The main actor validates the complete packet, applies its state and child changes, then runs the commands. There is no synchronous result. Use a declared event for a response.
- A removed view drops pending work. Calling a stale ref throws. A rejected packet can retry its properties without replaying commands. If SwiftUI has yet to create the underlying NSView, the host can hold up to 64 commands for that node until it appears. Removing the node discards them.
- Commands require a retained AppKit object. A SwiftUI value can embed that object. The API exposes only the cases the module author declares.

The [meter implementation](../packages/core/tests/fixtures/native/ProbeMeter.swift), [declaration](../packages/core/tests/fixtures/native/module.json) and [three working examples](../tools/check/native/modules.ts) cover the whole round trip. All three return the sequence 3, 6, 0, 7, then report 8.75 dB from the selected scale.

## Call a Swift service

A command targets a mounted control. To call Swift independently of any view, declare a service. You can list `services` alongside `views` in `native/module.json` or leave out `views` entirely. The [tested example](../packages/core/tests/fixtures/services) implements a tiny in-memory index. Add its directory to your project’s `foreign-views.json`, then run `bun run modules <project>` and restart the development window. For a [Swift-owned host](embedded.md#link-a-custom-native-control), run `bun run modules --swift <project>` and compile both Swift files into your target.

```json
{
  "module": "IndexService",
  "sources": ["Index.swift"],
  "services": [{
    "type": "BookIndex",
    "name": "test.index@1",
    "records": {
      "Query": { "text": "string", "start": "integer?" },
      "Hit": { "title": "string", "page": "integer" }
    },
    "methods": {
      "search": { "input": "Query", "output": "Hit[]" }
    }
  }]
}
```

Write one static Swift method per entry. A method can have an unlabeled parameter or no parameter (`"input": "void"`). Each returns its declared type or `Void`. The generator checks the signature at compile time. At runtime it dispatches the declared names only.

```swift
import ForeignViewsModules

enum BookIndex {
    static func search(_ request: BookIndexQuery) async throws -> [BookIndexHit] {
        guard !request.text.isEmpty else {
            throw NativeServiceFailure("empty", "Enter a search term")
        }
        let titles = ["Harbor lights", "Sea birds", "River harbor"]
        try Task.checkCancellation()
        return titles.enumerated().compactMap { i, title in
            guard i >= (request.start ?? 0), title.lowercased().contains(request.text) else { return nil }
            return BookIndexHit(page: i + 1, title: title)
        }
    }
}
```

Pass `requires: requiredNative` in your window or panel options to check every linked interface. `requiredViews` and `requiredServices` are also exported separately. You can check one optional service with `supportsNativeService(BookIndex, nativeCapabilities())` from `@foreign-views/core`. Call a service from an event handler, a component effect or the synchronous app builder.

```ts
import { BookIndex, requiredNative } from "./foreign-views.generated";

export const windowOptions = {
  title: "Index", width: 400, height: 300, requires: requiredNative,
};

let pending: AbortController | undefined;
async function search(term: string) {
  pending?.abort();
  const controller = pending = new AbortController();
  try {
    const hits = await BookIndex.search({ text: term, start: 1 }, {
      signal: controller.signal, timeoutMs: 3000,
    });
    if (controller === pending) console.log(hits);
  } catch (error) {
    if (!controller.signal.aborted) console.error(error);
  }
}
// In an event handler, call void search("harbor") to find page 3.
```

Start a new controller for each search. Call `pending?.abort()` when the query changes and on cleanup. Use a React effect cleanup, Solid’s `onCleanup` or AppKit’s `onHotDispose` for a reloaded builder. Guard against older results that finished before cancellation. A timeout rejects with `NativeServiceError` code `timeout`. An abort uses the signal’s reason. Handle both in the caller. Throw `NativeServiceFailure(code, message)` to give TypeScript a specific error. Other Swift errors become a generic `failed` error.

Each window or embedded panel owns a separate queue. Up to 64 requests can be in flight. Method names and arguments share a 256 KiB request budget. Replies have a separate 256 KiB limit and the usual [record bounds](#records-and-arrays). Large data should stay native or use paging. A call and its eventual result use independent messages. They do not count as view commits or alter the view tree. Cancellation requests Swift task cancellation and suppresses late replies. Check for cancellation inside long loops. A job that ignores cancellation holds a slot until it finishes.

The host decodes requests off the main actor. Use `@MainActor` explicitly for methods accessing AppKit. The host isolates request IDs and lifetimes. If a service uses mutable static Swift state, the app must choose how to synchronize and separate that state. Use [the live checks](../tools/check/native/modules.ts) and [two-panel test](../packages/native/Tests/ForeignViewsEmbeddedTests/EmbeddedTests.swift) as examples.

## Reuse a local Swift package

Add `packages` alongside `sources` and `views` in a module's `module.json`. Each path is relative to that **module** directory. In this example, `Color Kit` and `LibraryApp` share a parent directory. The module lives in `LibraryApp/native`.

```json
"packages": [
  { "path": "../../Color Kit", "product": "InkLabels" },
  { "path": "../../Color Kit", "product": "TitleFormat" }
]
```

Choose library products from the package's `Package.swift`. The module's Swift files import the targets those products expose, for example `import Swatches` and `import Formatting`. The checkout directory, package name, product name and Swift import can all be different. Two products can share a checkout. Use distinct checkout directory names for distinct packages.

Restart development after editing the Swift package or its resources. SwiftPM rebuilds the dependency in place. Re-run `bun run modules` if you change the interface of a view. A package-only edit leaves the TypeScript bindings unchanged.

Only link trusted packages. SwiftPM evaluates their manifests and resolves their own dependencies. The Foreign Views manifest accepts local paths. It has no field for a remote URL or branch. Keep your dependencies and their licenses with your project when sharing its sources.

**Try the complete path.** Run `bun run check swiftpm` from the SDK checkout. [The fixture](../tools/check/release/swiftpm.ts) builds a standalone project with an automatic library, a dynamic library and a text resource read through `Bundle.module`. It changes both code and data, intentionally fails a build, launches the previous version and then verifies a clean release after both source directories have been removed. The [bundle builder](../tools/cli/release/bundle.ts) stages SwiftPM's companion dynamic libraries in `Contents/Frameworks` and resource bundles in `Contents/Resources`.

## Compatibility and build boundary

The [generator](../packages/core/src/generator.ts) computes a deterministic 128-bit interface fingerprint from the component ID, implementation kind, props, records, events, binding pairs, commands, child support, slot names, binary flag and any generated initializer with its OS requirement. It is a compatibility check. Supply `requires: requiredViews` for preflight before a window opens. For an optional feature, call `supportsNativeView(Badge, nativeCapabilities())` inside `launch` and create a fallback if absent. The native side validates the interface again before applying each module update.

[The linker](../tools/cli/modules.ts) creates a local SwiftPM package under `.build/modules`, with separate targets for the contracts, each module and the host. Only the listed module sources and their explicit dependencies enter the build. They run with the app's permissions. The builder handles local SwiftPM products and companion resource bundles. It does not configure external binary frameworks, entitlements or runtime plug-in loading. Check Apple API availability in the Swift implementation.

Run `bun run check modules` to compile local targets, receive a SwiftUI event, make three edits through a stepper and toggle, correct the last edit and drive an AppKit meter in real TypeScript, React and Solid windows. The check also verifies rejection by the stock host. [Tests](../packages/core/tests/generator.test.ts) cover deterministic output, invalid input and collisions.
