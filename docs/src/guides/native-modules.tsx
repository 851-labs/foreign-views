import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function NativeModules() {
  return (
    <article id="native-modules">
      <h1>Native modules</h1>
      <p>Give a TypeScript app access to Swift controls and services. Start with a working reading tracker, then generate a slider or toggle from the macOS SDK.</p>

      <h2 id="reading-project">Run a tracker with generated controls</h2>
      <p>From the <GuideLink id="setup">SDK checkout root</GuideLink>, create Reading in a new sibling directory. The default uses plain TypeScript with SwiftUI controls. Add <code>--react</code> or <code>--solid</code> to the first command for JSX.</p>
      <Snippet>{`bun run create-app ../Reading --swiftui
cd ../Reading
bun install --ignore-scripts
bun run check
bun run dev`}</Snippet>
      <p>The tracker starts at page 48 of 120. Use the Stepper to turn one page or press Return to advance by ten. Turn on <strong>Show pages left</strong> and edit the book title in <code>src/App.ts</code> or <code>src/App.tsx</code>. The setting and page survive the edit.</p>
      <Screenshot name="Reading" file="reading-window.jpg" width={460} height={316}
        alt="The Long Crossing at 40 percent with native SwiftUI controls" />
      <p>Open <code>Reading/foreign-views.json</code>. It points at <code>./src/native</code>, where <code>module.json</code> describes each control. Find <code>SystemToggle</code> and compare its <GuideLink id="module-styles">SwiftUI modifiers</GuideLink> with the switch in the window. The generator reads those declarations to write <code>src/foreign-views.generated.ts</code>.</p>
      <p>After changing a declaration, stop the app and run these commands in <code>Reading/</code>. They regenerate the bindings, verify that the output matches the declarations and launch the updated app.</p>
      <Snippet>{`bun run modules
bun run modules --check
bun run dev`}</Snippet>
      <p>Use a <GuideLink id="module-services">service</GuideLink> to run Swift code without mounting a view. For a complete project with two views and a service, <GuideLink id="extensions">build an inbox search</GuideLink>. If Swift owns the window, <GuideLink id="embedded-modules">register the module in the host</GuideLink>.</p>

      <h2 id="module-manifest">Connect the two manifests</h2>
      <p>Close Reading and return to the SDK checkout root. Run the next two exercises there. Each creates a separate app under <code>apps/</code>.</p>
      <ol>
        <li>Put <code>{`{"modules":["./native"]}`}</code> in <GuideLink id="api-config-foreign-views">foreign-views.json</GuideLink> beside <code>App.ts</code>. Each path resolves from this file. Only include directories you trust to compile into the app.</li>
        <li>Put the control declaration in <GuideLink id="api-config-module">native/module.json</GuideLink>. The <code>module</code> names a Swift target. Each <code>type</code> supplies the generated TypeScript names. The versioned <code>name</code> identifies the interface at runtime.</li>
        <li>Run <code>bun run modules</code> with the app directory name. Keep <code>foreign-views.generated.ts</code> with the sources. Change the manifest and regenerate to edit the contract.</li>
      </ol>
      <p>For a <GuideLink id="new-project">generated starter</GuideLink>, keep <code>foreign-views.json</code> at the project root and set <code>{`{"modules":["./src/native"]}`}</code>. Save the declaration in <code>src/native/module.json</code>. Run <code>bun run modules</code> from the project root to generate <code>src/foreign-views.generated.ts</code>.</p>
      <p>Use <code>string</code>, <code>boolean</code>, finite <code>number</code> or safe <code>integer</code> for scalar properties. Append <code>?</code> for an optional property. An event can carry a value or <code>void</code>. Use <GuideLink id="module-records">records</GuideLink> for structured data.</p>

      <h2 id="module-controls">Generate an AppKit slider</h2>
      <p>Use a declaration for an <code>NSControl</code> with <code>init(frame:)</code>, writable scalar properties and target-action. Inspect a slider, then ask Swift to check the complete selection. These commands print the accepted properties and one JSON module without opening a window.</p>
      <Snippet>{`bun run appkit NSSlider
bun run appkit NSSlider --props minValue,maxValue,isContinuous --bind doubleValue --emit`}</Snippet>
      <p>In <code>apps/Mixer</code>, add the app manifest above. Save the second command’s JSON as <code>native/module.json</code>. For an existing module, merge the new entry into its <code>views</code> array. Pick distinct names and types when exposing two forms of the same control.</p>
      <p>Save this example as <code>apps/Mixer/App.ts</code>. <code>--bind</code> connects the current value to <code>onChange</code>. The callback accepts a value up to 80 and corrects larger edits.</p>
      <Snippet>{`import { column, NSTextField } from "@foreign-views/appkit";
import { SystemNSSliderView, requiredViews } from "./foreign-views.generated";

export const windowOptions = {
  title: "Mixer", width: 380, height: 180, requires: requiredViews,
};

export default function App() {
  const value = new NSTextField({ text: "25%" });
  const slider = new SystemNSSliderView({
    minValue: 0, maxValue: 100, isContinuous: true, doubleValue: 25,
    layout: { accessible: "Gain", width: 220 },
    onChange(next) {
      const gain = Math.min(next, 80);
      slider.set({ doubleValue: gain });
      value.stringValue = Math.round(gain) + "%";
    },
  });
  return column([slider, value], { align: "center", spacing: 12, padding: 44 });
}`}</Snippet>
      <p>Generate the bindings, then open the development window. Drag to the right edge, check that the readout settles at <strong>80%</strong> and close the window.</p>
      <Snippet>{`bun run modules Mixer
bun run dev Mixer`}</Snippet>
      <p>If the generator reports <code>Set the control range before setting its value</code>, move <code>minValue</code> and <code>maxValue</code> ahead of <code>doubleValue</code> in <code>control.properties</code>. The assignment order comes from the declaration. A push button can use <code>--press</code> for a single <code>onPress</code> event instead of a binding.</p>
      <p>For an offline picker, <code>bun run appkit --html &gt; AppKit.html</code> writes a local catalog. Check the final selection with its suggested command. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/native/appkit.ts">slider and switch test</a> shows how to exercise a generated view without a visible launch.</p>

      <h2 id="module-initializers">Generate a SwiftUI toggle</h2>
      <p>Inspect the call forms on this Mac. <code>--emit</code> prints a complete module for the shortest checked form of each requested control. Add <code>--form</code> with an ID from the first command to choose a particular overload for one control.</p>
      <Snippet>{`bun run swiftui Toggle
bun run swiftui Stepper Gauge --emit
bun run swiftui --html > SwiftUI.html`}</Snippet>
      <p>The last command writes a local catalog with TypeScript, React and Solid examples. Compilation checks the call shape. You supply valid values, resources and the enclosing SwiftUI environment.</p>
      <p>For a toggle with a custom caption, create <code>apps/Preferences/native</code> and put the <GuideLink id="module-manifest">app manifest</GuideLink> in <code>apps/Preferences</code>. Save the next two files relative to <code>apps</code>. This declaration needs no handwritten Swift.</p>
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
      <p>From the checkout root, generate the bindings and open Preferences. Switch <strong>Notifications</strong> on and off. The text below it should follow each edit.</p>
      <Snippet>{`bun run modules Preferences
bun run dev Preferences`}</Snippet>
      <p>Swift checks argument labels and order. Use <code>_</code> for an unlabeled argument, <code>value</code> for a scalar, <code>binding</code> for a two-way value, <code>action</code> for a void callback and <code>slot</code> for a view builder. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/native/initializers.ts">initializer tests</a> exercise each renderer and reject incorrect labels and types.</p>
      <p>For React or Solid, import <code>nativeComponent</code> and <code>Text</code> from the renderer. Wrap the generated <code>Notifications</code> definition once, outside the component. Supply the same <code>enabled</code> state and <code>onChange</code> handler, plus <code>{`slots={{ caption: <Text>Notifications</Text> }}`}</code>.</p>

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
      <h2 id="module-swift">Write a SwiftUI view</h2>
      <p>Use a handwritten SwiftUI view when the interaction needs local state or a custom layout. In <GuideLink id="scope">Scope</GuideLink>, SwiftUI owns whether the speed popover is open. The app owns the speed it displays.</p>
      <p>List <code>PlaybackRate.swift</code> in <code>sources</code>. This entry in <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/native/module.json">Scope’s views array</a> describes the data the generator supplies to the <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/native/PlaybackRate.swift">SwiftUI implementation</a>.</p>
      <Snippet>{`{
  "type": "PlaybackRate",
  "name": "scope.playback-rate@3",
  "kind": "swiftui",
  "props": { "speed": "number" },
  "events": { "onRate": "number" },
  "bindings": { "speed": "onRate" },
  "slots": ["label", "heading"]
}`}</Snippet>
      <p>The generated factory passes <code>options</code> and <code>events</code> first. This view also takes <code>bindings</code> and <code>slots</code>. For a single group of children, see <GuideLink id="extensions-swift">Badge and NativeChildren</GuideLink>. A leaf can omit both kinds of child content.</p>

      <h2 id="module-slots">Place content in named slots</h2>
      <p>Use <code>"slots": ["label", "heading"]</code> in place of <code>"children": true</code> to put content in separate parts of a SwiftUI view. In <GuideLink id="scope">Scope</GuideLink>, the button uses <code>slots.label</code>. The popover uses <code>slots.heading</code>. Their native groups keep separate identities even if one contains several views.</p>
      <p>Pass a keyed object as the constructor’s second argument in plain TypeScript. In JSX, wrap the definition with <code>nativeComponent</code> and pass a <code>slots</code> prop. The order of the object’s keys doesn’t matter. Adding or reordering names in the manifest changes the compiled interface.</p>
      <Snippet>{`import { Text } from "@foreign-views/swiftui";
import { PlaybackRateView } from "./foreign-views.generated";

const label = new Text("1×");
const rate = new PlaybackRateView({
  speed: 1,
  onRate(value) {
    const speed = Math.round(value * 100) / 100;
    rate.set({ speed });
    label.setText(speed + "×");
  },
}, { heading: new Text("Playback speed"), label });`}</Snippet>
      <p>Supply every slot. To replace a single slot later, call <code>rate.setSlot("heading", new Text("Choose speed"))</code>. In JSX, an empty fragment keeps an unused slot present.</p>

      <h2 id="module-bindings">Accept or correct a native edit</h2>
      <p>Pair one required scalar prop with a distinct event of the same type. A SwiftUI component receives a <code>Binding</code> for each pair. It can write a value before the script worker has processed the previous edit. In Scope the slider and the presets write the same <code>Binding&lt;Double&gt;</code>.</p>
      <Snippet>{`Slider(value: bindings.speed, in: 0.25...2, step: 0.05)
Button("Normal speed") { bindings.speed.wrappedValue = 1 }`}</Snippet>
      <ol>
        <li>Accept an edit by setting the prop in its handler, as <code>rate.set</code> does above. In JSX, update the corresponding state or signal.</li>
        <li>Set a corrected value to normalize the input. Leaving the prop unchanged tells the control to return to the previous value. The generated binding sends the event automatically.</li>
        <li>For asynchronous work, accept the value first. After awaiting the result, check <code>edit.isCurrent()</code> using the second argument of <code>onRate(value, edit)</code>. A newer native edit to that field or removing the view invalidates it. Track requests started by programmatic changes separately.</li>
      </ol>
      <p>Each field has its own revision. An old reply for the slider cannot overwrite a newer drag or block a correction to a different field. The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/fixtures/native/ProbeAdjust.swift">binding test</a> writes a level, flips a toggle and writes another level in one turn. Run <code>bun run check modules</code> offscreen to see the worker correct 4 to 3.</p>

      <h2 id="module-records">Pass records and arrays</h2>
      <p>A view’s <code>records</code> section describes nested props, command arguments and event results. This excerpt from <GuideLink id="tidepool">Tidepool</GuideLink> generates <code>TidePlotSample</code> and <code>TidePlotCursor</code> types in both languages.</p>
      <Snippet>{`"records": {
  "Sample": { "minute": "integer", "height": "number" },
  "Cursor": { "sample": "Sample", "rising": "boolean" }
}`}</Snippet>
      <p>The chart takes <code>samples: "Sample[]"</code> and returns <code>onSelect: "Cursor"</code>. A drag changes only the cursor and the readout. Append <code>?</code> to an optional field type. Prefer a separate binary payload for bulk data.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/modules.md#records-and-arrays">Limits and examples</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/tidepool/src/native/module.json">Manifest</a></p>
      <p>When a data source can change under an event, use a required integer <code>revision</code> property. Increment it when the snapshot changes and send the originating value with <code>events.onSelect(cursor, revision: options.revision)</code>. The worker ignores stale selections. Reserve this pattern for a separate view from two-way bindings.</p>

      <h2 id="module-appkit">Manage a retained NSView</h2>
      <p>Choose <code>kind: "appkit"</code> for an existing view, a delegate or a data source. The <GuideLink id="extensions-swift">inbox search field</GuideLink> implements <code>NativeComponent</code>. Each mounted instance keeps the same <code>view</code> through updates.</p>
      <ol>
        <li>Validate inputs in <code>prepare(_:data:previous:)</code>. Keep it free of UI changes because another operation in the packet can still fail. The default accepts plain options. To consume a <code>Uint8Array</code>, declare <code>binary: true</code> and decode the separate data there.</li>
        <li>Connect delegates in <code>init(context:)</code>. Apply accepted state on the main actor in <code>update</code>. Containers opt into <code>acceptsChildren</code> and lay out the views received by <code>setChildren</code>.</li>
        <li>On removal, stop timers, cancel work and disconnect targets and delegates in <code>dismantle()</code>. A retired <code>NativeContext</code> drops late events.</li>
      </ol>
      <p>Scope’s <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/native/GridInk.swift">color well</a> deactivates the shared color panel and clears its action and target. See the <GuideLink id="api-swift">Swift protocols</GuideLink> for the implementation requirements.</p>

      <h2 id="module-controller">Host an NSViewController</h2>
      <p>Use <code>kind: "controller"</code> and <code>NativeControllerComponent</code> for a leaf with native appearance and focus handling. Return one stable <code>controller</code>. Load its view in Swift. The host manages containment and the outer frame. Keep internal children in the controller.</p>
      <p>A parent can hide the view temporarily. Use appearance callbacks for work that depends on visibility and <code>dismantle()</code> for final cleanup. See <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/src/native/Reader.swift">Folio’s PDF reader</a> and the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsNativeTests/ControllerTests.swift">containment tests</a>.</p>

      <h2 id="module-commands">Send a command to a mounted view</h2>
      <p>A meter’s limit is a property. An increment is a request. Declare <code>{`"commands": { "increment": "integer", "reset": "void" }`}</code> on a retained AppKit view or controller. Implement <code>perform</code> in Swift with the generated command enum. Call <code>meter.command("increment", 3)</code> on a mounted view or JSX ref. Two calls advance the meter twice.</p>
      <p>Keep <code>NativeComponent</code> or <code>NativeControllerComponent</code> on the class. When the manifest declares <code>commands</code>, the generator adds <GuideLink id="api-swift-foreign-views-modules-native-command-component">NativeCommandComponent</GuideLink> in an extension. Adding it by hand as well causes a redundant conformance error. For a manually registered control, add <code>NativeCommandComponent</code> alongside the view or controller protocol.</p>
      <p>The host validates the whole packet, applies state changes and runs requests in order. Rejection drops the commands. A detached ref throws. Send an event to report the result. The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/fixtures/native/ProbeMeter.swift">meter fixture</a> reports 3, 6, 0 and 7 after two increments, a reset and another increment.</p>

      <h2 id="module-services">Call Swift without mounting a control</h2>
      <p>A module can declare <code>services</code> alone or alongside <code>views</code>. Define a record for multiple arguments and use <code>void</code> for an empty input or output. Write one static <code>async throws</code> method per declaration. Its single input, if present, is unlabeled. Follow <GuideLink id="extensions-contract">InboxIndex</GuideLink> from its method declaration to the <GuideLink id="extensions-bindings">TypeScript caller</GuideLink>.</p>
      <p>The generated client returns a promise. Call it from an event handler, a renderer effect or the synchronous app builder. A call before a window or panel is available rejects with <code>unavailable</code>. The host dispatches the declared method off the UI thread. Mark UI work <code>@MainActor</code>. Shared mutable service state needs its own isolation even when each panel has an independent request queue.</p>
      <ul>
        <li>Use <code>AbortController</code> for superseded work. Aborting rejects with the signal’s reason. A positive <code>timeoutMs</code> expires with <code>NativeServiceError</code> code <code>timeout</code>. Swift receives a cancellation request and late replies are discarded.</li>
        <li>Throw <code>NativeServiceFailure(code, message)</code> for a specific public error. Other Swift errors reach the caller as <code>failed</code>. Handle errors at the call site and leave the view usable.</li>
        <li>Each window or panel allows 64 outstanding requests. The next can fail with <code>busy</code>. A cancelled task that keeps running can still occupy a slot. Requests and replies have separate 256 KiB limits. Page larger results.</li>
      </ul>
      <p>In <GuideLink id="folio">Folio</GuideLink>, a <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/src/native/Index.swift">Swift actor</a> searches a PDF while PDFKit displays the current page. Run <code>bun run check folio</code> at the checkout root for an offscreen check.</p>

      <h2 id="module-packages">Link a SwiftPM product</h2>
      <p>Suppose <code>LibraryApp</code> and <code>Color Kit</code> are siblings. Add these entries under <code>packages</code> in <code>LibraryApp/native/module.json</code>. Paths start at the module directory. Use library product names from the package manifest.</p>
      <Snippet>{`"packages": [
  { "path": "../../Color Kit", "product": "InkLabels" },
  { "path": "../../Color Kit", "product": "TitleFormat" }
]`}</Snippet>
      <p>In the <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/release/swiftpm.ts">local package test</a>, those products expose the Swift targets <code>Swatches</code> and <code>Formatting</code>. The view imports the target names. SwiftPM evaluates the trusted package manifest and resolves its dependencies. Use a local checkout for each package.</p>
      <p>Restart development after editing Swift or package resources. A package-only change leaves the TypeScript contract intact. The app builder copies dynamic libraries into <code>Contents/Frameworks</code> and resource bundles into <code>Contents/Resources</code>. Run <code>bun run check swiftpm</code> offscreen to verify that both Bun and JavaScriptCore releases work after the test removes its source directories.</p>

      <h2 id="module-build">Register and build a linked host</h2>
      <p>The <GuideLink id="api-cli-checkout">SDK checkout commands</GuideLink> handle registration for TypeScript-owned windows. They create a SwiftPM target per module and call each target’s <code>ForeignViewsBindings.install(in:)</code>. The Bun app loads the linked library. A standalone JavaScriptCore app links those factories into its Swift executable. For a Swift-owned scene, <GuideLink id="embedded-modules">install the factories in the program</GuideLink>.</p>
      <p>Try the module from <GuideLink id="scope">Scope</GuideLink> at the checkout root. The first command checks its bindings. The others build signed local apps in <code>.build/apps/scope.app</code> and <code>.build/jsc/scope.app</code>. Both use <code>apps/scope/src/main.ts</code>. Neither command opens the app.</p>
      <Snippet>{`bun run modules --check scope
bun run build --project apps/scope
bun run build --project apps/scope --jsc`}</Snippet>
      <p>In an <GuideLink id="api-cli-project">independent starter</GuideLink>, use <code>bun run modules</code> and <code>bun run build</code> from the starter root. Include the generated TypeScript file with the manifest. A stale file or missing capability calls for <GuideLink id="extensions-errors">regeneration and a host rebuild</GuideLink>.</p>

      <h2 id="module-availability">Make a control optional</h2>
      <p>Set <code>minimumMacOS</code> inside <code>initializer</code> or <code>control</code> for a newer API, for example <code>"27.0"</code>. The build SDK must know the API. Older systems skip registration. A required control then fails the capability check before mounting.</p>
      <p>For a fallback, leave that definition out of <code>requires</code>. In the app builder, import <code>nativeCapabilities</code> and <code>supportsNativeView</code> from <code>@foreign-views/core</code> and check <code>supportsNativeView(Notifications, nativeCapabilities())</code> before creating <code>NotificationsView</code>. Render a simpler control if the check fails. Use <code>supportsNativeService</code> for an optional service. Matching the versioned name alone is insufficient because the generated interface fingerprint must also agree.</p>
    </article>
  );
}
