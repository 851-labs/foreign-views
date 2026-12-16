import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function NativeModules() {
  return (
    <article id="native-modules">
      <h1>Native modules</h1>
      <p>When you need an Apple API the SDK doesn’t expose, write the missing part in Swift. A manifest generates typed properties, event methods and constructors for TypeScript, React and Solid.</p>
      <h2 id="module-manifest">Declare a component</h2>
      <p>Create <code>apps/BadgeLab</code> and a <code>native</code> directory inside it. Save these files relative to <code>apps/BadgeLab</code>. The app lists local source directories explicitly. Use trusted sources because they compile into the app.</p>
      <Snippet file="foreign-views.json">{`{ "modules": ["./native"] }`}</Snippet>
      <Snippet file="native/module.json">{`{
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
}`}</Snippet>
      <p>The name ends in a major version. Properties accept <code>string</code>, <code>boolean</code>, finite <code>number</code> and safe <code>integer</code>. Append <code>?</code> for an optional property. Events can also use <code>void</code>.</p>
      <h2 id="module-swift">Write the SwiftUI view</h2>
      <p>The generator supplies <code>BadgeOptions</code> and <code>BadgeEvents</code> in the same Swift target. The button can call back into TypeScript. SwiftUI owns layout and focus.</p>
      <Snippet file="native/Badge.swift">{`import ForeignViewsModules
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
}`}</Snippet>
      <h2 id="module-build">Build and launch</h2>
      <p>The development runner uses <code>App.ts</code>. A standalone build also needs <code>main.ts</code>. The required view list checks that the native host supports these specific interfaces before a window opens.</p>
      <Snippet file="App.ts">{`import { column } from "@foreign-views/appkit";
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
}`}</Snippet>
      <Snippet file="main.ts">{`import { runApp } from "@foreign-views/appkit";
import App, { windowOptions } from "./App";
runApp(windowOptions, App);`}</Snippet>
      <p>Run these commands from the repository root.</p>
      <Snippet>{`bun run modules BadgeLab
bun run dev BadgeLab`}</Snippet>
      <p>Click <strong>Clear</strong>. The count changes to “Empty”. Close the window, then build a standalone version.</p>
      <Snippet>{`bun run build --project apps/BadgeLab --open`}</Snippet>
      <p>Commit the generated <code>foreign-views.generated.ts</code> alongside your sources. Regenerate after manifest changes. Restart after a Swift edit. Run <code>bun run modules --check</code> to find stale bindings.</p>
      <h2 id="module-controls">Use an AppKit control</h2>
      <p>Run <code>bun run appkit</code> for the list of controls. Inspect a class, then choose which properties TypeScript should set. For a slider, set the limits first. Bind its value to receive changes through <code>onChange</code>.</p>
      <Snippet>{`bun run appkit NSSlider
bun run appkit --html > AppKit.html
bun run appkit NSSlider --props minValue,maxValue --bind doubleValue --emit
bun run appkit NSButton --props title --press --emit`}</Snippet>
      <p>Open <code>AppKit.html</code> to pick properties offline. Try moving <code>doubleValue</code> ahead of the range to see why assignment order matters. Choose <strong>Reset</strong> to restore the slider. The output tabs show the module, a typed factory and matching React and Solid components. The page uses your SDK scan. Run its suggested command to compile your full selection before copying the declaration.</p>
      <p>Each export includes a complete declaration. Save one in a new <code>native/module.json</code> or merge the desired entries under <code>views</code>. Add the module to your project and regenerate the bindings. The Swift compiler checks the selected properties. You supply valid values for the control.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#discover-appkit-controls">AppKit discovery and slider example</a></p>
      <h2 id="module-initializers">Use a SwiftUI initializer</h2>
      <p>Run <code>bun run swiftui</code> for the list of calls your installed SDK can compile. Compare the signatures with <code>bun run swiftui Toggle</code>. Add <code>--emit</code> to get a complete declaration. The tool checks Swift compilation. Your app supplies the right values and the surrounding views.</p>
      <Snippet>{`bun run swiftui Stepper Gauge --emit
bun run swiftui --html > SwiftUI.html`}</Snippet>
      <p>Open <code>SwiftUI.html</code> for a searchable offline catalog. Pick a call to see its declaration and matching code in plain TypeScript, React or Solid.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#discover-swiftui-controls">Discover SwiftUI controls</a></p>
      <p>To expose an existing SwiftUI control, declare the initializer. In a new <code>apps/Preferences</code> directory, use <code>{`{"modules":["./native"]}`}</code> for <code>foreign-views.json</code>. Put the declaration below in <code>native/module.json</code>. The module needs no handwritten Swift.</p>
      <Snippet file="Preferences/native/module.json">{`{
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
}`}</Snippet>
      <p>The generated factory calls <code>{`SwiftUI.Toggle(isOn: bindings.enabled, label: { slots.caption })`}</code>. Use the generated class in <code>App.ts</code>.</p>
      <Snippet file="Preferences/App.ts">{`import { Text, VStack } from "@foreign-views/swiftui";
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
}`}</Snippet>
      <Snippet>{`bun run modules Preferences
bun run dev Preferences`}</Snippet>
      <p>Swift checks the argument labels and overload. Use <code>_</code> for an unlabeled argument. Use <code>value</code> for a scalar prop, <code>binding</code> for a two-way value, <code>action</code> for a void callback and <code>slot</code> for a view builder. An optional <code>minimumMacOS</code> string such as <code>"27.0"</code> gates registration. For complex types or custom behavior, write the view in Swift.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#generate-a-swiftui-initializer">Argument mapping and availability</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/fixtures/initializers/module.json">Six declarations</a></p>

      <h2 id="module-pickers">Connect dates and colors</h2>
      <p>Both frameworks can use the same TypeScript state. Pick an instant with <code>Date.UTC(2026, 5, 21, 16, 30)</code> and a fixed sRGB color with <code>0x186d67ff</code>. The last byte is alpha. The generated <code>onChange</code> receives a number in the same format.</p>
      <Snippet>{`bun run swiftui DatePicker ColorPicker --emit
bun run appkit NSDatePicker --bind dateValue --emit
bun run appkit NSColorWell --bind color --emit`}</Snippet>
      <p>Use <code>selection</code> in SwiftUI, or <code>dateValue</code> and <code>color</code> on the two AppKit controls. To map your own types, supply a <a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#convert-a-field-to-a-native-type">Swift value adapter</a>.</p>
      <h2 id="module-styles">Style a SwiftUI control</h2>
      <p>In the <GuideLink id="reading-project">reading tracker</GuideLink>, the toggle accepts a title and a binding. These entries in <code>initializer.modifiers</code> apply SwiftUI calls in order. The last two expose a single named control to accessibility tools.</p>
      <Snippet file="SwitchStyle.json">{`[
  { "name": "toggleStyle", "arguments": [{ "label": "_", "member": "switch" }] },
  { "name": "controlSize", "arguments": [{ "label": "_", "member": "small" }] },
  { "name": "tint", "arguments": [{ "label": "_", "member": "teal" }] },
  { "name": "accessibilityElement", "arguments": [{ "label": "children", "member": "combine" }] },
  { "name": "accessibilityLabel", "arguments": [{ "label": "_", "value": "title" }] }
]`}</Snippet>
      <p>Use <code>member</code> for a style such as <code>.teal</code>, <code>literal</code> for a constant or <code>value</code> for a prop that changes while the app runs. You can also pass bindings, named slots and actions. Regenerate the bindings and restart after changing a declaration.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#apply-swiftui-modifiers-in-order">Modifier arguments and validation</a></p>
      <h2 id="module-slots">Named slots</h2>
      <p>Use <code>"slots": ["label", "heading"]</code> in place of <code>"children": true</code> to put content in separate parts of a SwiftUI view. In <GuideLink id="scope">Scope</GuideLink>, the button uses <code>slots.label</code>. The popover uses <code>slots.heading</code>. Their native groups keep separate identities even if one contains several views.</p>
      <p>Pass a keyed object as the constructor’s second argument in plain TypeScript. In JSX, wrap the definition with <code>nativeComponent</code> and pass a <code>slots</code> prop. The order of the object’s keys doesn’t matter. Adding or reordering names in the manifest changes the compiled interface.</p>
      <h2 id="module-records">Records and arrays</h2>
      <p>A view’s <code>records</code> section describes nested props, command arguments and event results. This excerpt from <GuideLink id="tidepool">Tidepool</GuideLink> generates <code>TidePlotSample</code> and <code>TidePlotCursor</code> types in both languages.</p>
      <Snippet>{`"records": {
  "Sample": { "minute": "integer", "height": "number" },
  "Cursor": { "sample": "Sample", "rising": "boolean" }
}`}</Snippet>
      <p>The chart takes <code>samples: "Sample[]"</code> and returns <code>onSelect: "Cursor"</code>. A drag changes only the cursor and the readout. Append <code>?</code> to an optional field type. Prefer a separate binary payload for bulk data.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#records-and-arrays">Limits and examples</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/tidepool/native/module.json">Manifest</a></p>
      <h2 id="module-bindings">Two-way SwiftUI bindings</h2>
      <p>In <GuideLink id="scope">Scope</GuideLink>, open the speed popover and drag the slider. SwiftUI reads the change immediately, even while TypeScript is processing an earlier edit. Declare <code>{`"bindings": { "speed": "onRate" }`}</code> for a numeric property and its numeric event. The generator supplies a <code>Binding&lt;Double&gt;</code> to <code>Slider(value: bindings.speed, in: 0.25...2)</code>.</p>
      <p>Set the new speed in <code>onRate(value, edit)</code>. You can round it or keep the previous value. Call <code>edit.isCurrent()</code> after an asynchronous lookup. It returns false after a newer edit to that field or after the view closes. <a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#two-way-swiftui-bindings">See the manifest and both sides of the binding</a>.</p>
      <h2 id="module-packages">Use a local Swift library</h2>
      <p>If your app and <code>Color Kit</code> are siblings, put <code>{`"packages": [{ "path": "../../Color Kit", "product": "InkLabels" }]`}</code> alongside <code>sources</code> in <code>native/module.json</code>. Use the library product from <code>Package.swift</code> and import its Swift target in your view.</p>
      <p>Choose a trusted package. SwiftPM runs the manifest and resolves its dependencies. Restart development after editing Swift or package resources. The app builder includes companion dynamic libraries and resource bundles. <a href="https://github.com/851-labs/foreign-views/blob/main/tools/verify-swiftpm.ts">The local package test</a> also verifies a moved app after removing the package checkout.</p>
      <h2 id="module-appkit">Bring an NSView</h2>
      <p>Use <code>kind: "appkit"</code> and implement <code>NativeComponent</code> to retain a native object. Validate input in <code>prepare</code>, apply accepted changes in <code>update</code> and remove delegates in <code>dismantle</code>. A binary property can carry a separate <code>Uint8Array</code> for larger datasets.</p>
      <h2 id="module-controller">Bring an NSViewController</h2>
      <p>Use <code>kind: "controller"</code> and implement <code>NativeControllerComponent</code> for a leaf with native appearance and focus handling. Return one stable <code>controller</code>. The host gives it a parent and sets its outer bounds. Use <code>dismantle</code> for final cleanup. <a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#bring-an-nsviewcontroller">Read the controller example</a>.</p>
      <h2 id="module-services">Call a Swift service</h2>
      <p>Declare a service and its method inputs and outputs in <code>native/module.json</code>. Write static <code>async throws</code> methods in Swift. Generate the bindings, use <code>requires: requiredNative</code> and call <code>{`await BookIndex.search({ text: "harbor" }, { signal, timeoutMs: 3000 })`}</code> inside an event handler. The result is a typed array. A service adds no views.</p>
      <p>Cancel obsolete work with <code>AbortController</code>. Each panel or window has its own 64-request limit. The request and response are capped at 256 KiB each. Swift can return a specific error via <code>NativeServiceFailure</code>. <a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#call-a-swift-service">See both sides of the call</a>.</p>
      <p>In <GuideLink id="folio">Folio</GuideLink>, a Swift actor searches a PDF while PDFKit keeps displaying the current page. The service sends matching page numbers and counts to TypeScript. A separate method fetches thumbnails in batches of six.</p>
      <h2 id="module-commands">Send a command</h2>
      <p>A meter’s limit is a property. An increment is a request. Declare <code>{`"commands": { "increment": "integer", "reset": "void" }`}</code> in the AppKit view’s manifest. Implement <code>perform</code> in Swift with the generated command enum. Use <code>meter.command("increment", 3)</code> on a mounted view or JSX ref. Two calls advance the meter twice.</p>
      <p>The native host validates the whole packet before applying state changes and running requests in order. A rejected packet drops its commands. A detached ref throws. Use an event for a result. <a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#native-commands">Try the working meter</a> with all three renderers.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#named-swiftui-slots">Typed examples</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/native/PlaybackRate.swift">SwiftUI popover</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/native/GridInk.swift">AppKit color well</a></p>
    </article>
  );
}
