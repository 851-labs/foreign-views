import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function Embedded() {
  return (
    <article id="embedded">
      <h1>Embed in SwiftUI</h1>
      <p>Mount a TypeScript, React or Solid panel in a SwiftUI app. Swift owns the window, menus and state. Each panel sends typed messages back to Swift and receives fresh values in return.</p>

      <h2 id="embedded-swatchbook">Try two independent editors</h2>
      <p><GuideLink id="swatchbook">Swatchbook</GuideLink> uses one <GuideLink id="api-swift-foreign-views-embedded-foreign-view"><code>ForeignView</code></GuideLink> for each end of a gradient. Bun bundles the panel at build time. Each mounted editor runs in its own JavaScriptCore context. If TypeScript opens your window, start with <GuideLink id="hybrid">Mix native views</GuideLink> instead.</p>
      <p>After <GuideLink id="setup">setup</GuideLink>, run these commands from the SDK checkout root. The first checks how the editor formats colors and rounds input. The second builds <code>Swatchbook.app</code> and tests a relocated copy offscreen.</p>
      <Snippet>{`bun test ./apps/swatchbook/tests
bun run check embedded`}</Snippet>
      <p>Expect nine native button actions across three renderers and a SwiftUI gradient that passes a Swift type check. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/src/Verification.swift">check</a> also confirms that reversing colors keeps the same buttons and switching renderers disconnects the old targets.</p>
      <Screenshot name="Swatchbook" file="swatchbook-window.jpg" width={1800} height={1311}
        alt="A gradient preview above separate Start and End color editors, each with its own hue, saturation and brightness controls." />
      <p>To try the app interactively, <code>bun run start swatchbook</code> builds and opens it. Choose <strong>Afterglow</strong>. In <strong>Start</strong>, press <strong>Rotate 30°</strong>. Its hue advances from 322° to 352° while <strong>End</strong> stays at 28°. Switch to React or Solid. The colors stay in place. Press <kbd>⌘ R</kbd> to swap them.</p>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/src/Swatchbook.swift">Swift scene</a> owns both colors. Each <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/src/Editor.swift">editor</a> receives its own <code>PanelInput</code>. The button sends <code>{`{ channel: "rotate" }`}</code>. Swift applies it to the current shade, then sends the updated input to that panel.</p>
      <p><strong>Make one edit.</strong> Close the app and replace the <code>label</code> helper in <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/src/panels/model.ts">apps/swatchbook/src/panels/model.ts</a>. All three renderers share it.</p>
      <Snippet>{`export const label = (channel: Channel) =>
  channel === "hue" ? "Hue (°)" : channel[0].toUpperCase() + channel.slice(1);`}</Snippet>
      <p>Rerun the two checks above to rebuild and test the scripts. On the next interactive launch, look for <strong>Hue (°)</strong> in both editors. An already loaded panel keeps its bundled script until you rebuild and restart it.</p>

      <h2 id="embedded-entry">Bundle a counter panel</h2>
      <p>For your own app, save <code>Panel.ts</code> at the checkout root or in an <GuideLink id="new-project">independent starter</GuideLink>. Call <GuideLink id="api-packages-appkit-embedded--embed"><code>embed</code></GuideLink> once at the top level. Its two type arguments describe the value from Swift and the reply to Swift.</p>
      <Snippet file="Panel.ts">{`import { button, NSButton } from "@foreign-views/appkit";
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
}, { requires: [button] });`}</Snippet>
      <p>Run this from the directory containing <code>Panel.ts</code>. It writes one JavaScript file, prints its byte count and exits without opening a window.</p>
      <Snippet>bun run embed Panel.ts Resources/Panel.js</Snippet>
      <p>The button sends a delta. Two quick presses can both count even if Swift hasn’t sent the first update back yet. <code>update</code> changes the title of the retained button.</p>

      <h2 id="swift-owner">Mount the panel in your Swift app</h2>
      <ol>
        <li>Use a macOS 26 or newer app with Swift 6.2 or newer. In Xcode, add <a href="https://github.com/851-labs/foreign-views">Foreign Views</a> as a Swift package at the same revision as the TypeScript SDK. For a local checkout, select the <a href="https://github.com/851-labs/foreign-views/blob/main/Package.swift">repository root</a>. For a starter, select <code>vendor/foreign-views/packages/native</code>.</li>
        <li>Link the <GuideLink id="api-swift">ForeignViewsEmbedded product</GuideLink> to the app target. Add <code>Resources/Panel.js</code> to that target’s <strong>Copy Bundle Resources</strong> phase.</li>
        <li>Add <code>PanelView.swift</code> to the app target. Use <GuideLink id="api-swift-foreign-views-embedded-foreign-program"><code>ForeignProgram</code></GuideLink> to describe the local script and its two message types. Keep the count in Swift so it survives a panel retry.</li>
      </ol>
      <Snippet file="PanelView.swift">{`import ForeignViewsEmbedded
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
}`}</Snippet>
      <p>Use this inside the scene’s content view. If a SwiftPM target owns the script, declare its resource in <code>Package.swift</code> and use <code>Bundle.module</code> there.</p>
      <Snippet>{`if let url = Bundle.main.url(forResource: "Panel", withExtension: "js") {
    PanelView(script: url)
} else {
    Text("Add Panel.js to Copy Bundle Resources.")
}`}</Snippet>
      <p>Build and run your Swift app to see <strong>Count 0</strong>. Press twice for <strong>Count 2</strong>. Change <code>send(1)</code> to <code>send(2)</code>, rebundle and rebuild the app. The first press in a fresh launch should now show <strong>Count 2</strong>.</p>

      <h2 id="embedded-jsx">Use React or Solid with the same host</h2>
      <p>Keep the same <GuideLink id="swift-owner">Swift host</GuideLink>. Both panels take the current count as input and send an increment of one. Save one version next to <code>Panel.ts</code> in the matching starter or SDK checkout. Its command replaces <code>Resources/Panel.js</code>. Rebuild the Swift target and press the button twice to check for <strong>Count 2</strong>.</p>
      <h3 id="embedded-react">React</h3>
      <p>Read <code>input</code> each time <GuideLink id="api-packages-react-embedded--embed">React renders the panel</GuideLink>. Send the increment from the press handler.</p>
      <Snippet file="ReactPanel.tsx">{`import { Button } from "@foreign-views/swiftui/react";
import { embed } from "@foreign-views/react/embedded";

embed<number, number>(({ input, send }) => (
  <Button label={"Count " + input} onPress={() => send(1)}/>
));`}</Snippet>
      <Snippet>bun run embed ReactPanel.tsx Resources/Panel.js</Snippet>
      <h3 id="embedded-solid">Solid</h3>
      <p>Read <code>props.input</code> inside the JSX so <GuideLink id="api-packages-solid-embedded--embed">Solid</GuideLink> tracks updates. Destructuring it when the panel starts captures the initial value.</p>
      <Snippet file="SolidPanel.tsx">{`/** @jsxImportSource @foreign-views/solid */
import { Button } from "@foreign-views/swiftui/solid";
import { embed } from "@foreign-views/solid/embedded";

embed<number, number>(props => (
  <Button label={"Count " + props.input} onPress={() => props.send(1)}/>
));`}</Snippet>
      <Snippet>bun run embed SolidPanel.tsx Resources/Panel.js</Snippet>
      <p>The file pragma selects the Solid compiler. You can also pass <code>--solid</code>. See <GuideLink id="swatchbook">Swatchbook</GuideLink> for two panels that share the same script and receive different inputs.</p>

      <h2 id="embedded-lifetime">Keep state across input changes</h2>
      <p>Use small JSON values. Swift input conforms to <code>Encodable</code>, <code>Equatable</code> and <code>Sendable</code>. Replies conform to <code>Decodable</code> and <code>Sendable</code>. Use strings for IDs larger than JavaScript’s safe integer range. Agree on date units on both sides.</p>
      <ul>
        <li><strong>Input changed.</strong> Swift updates the existing panel. The worker computes native changes on its private serial queue. The main actor validates and applies them. Messages reach the current Swift callback asynchronously.</li>
        <li><strong>Script URL or Swift identity changed.</strong> A new tree and JavaScript context start. Use <code>.id(attempt)</code> for retry. Using the count as the ID would recreate the editor on every press.</li>
        <li><strong>Panel disappeared.</strong> The host drops late messages, unmounts the tree and cancels timers. Release subscriptions in the imperative builder’s optional <code>dispose()</code>, a React effect cleanup or Solid’s <code>onCleanup</code>. Disconnect native delegates in <GuideLink id="module-appkit">dismantle()</GuideLink>.</li>
      </ul>
      <p>A panel can use ECMAScript, timers, microtasks and basic logging. Keep files, networking and application menus in Swift, or use a <GuideLink id="module-services">native service</GuideLink>. A <GuideLink id="windows">Bun window</GuideLink> supports Bun and Node APIs, Inspector and Fast Refresh. Load only trusted code. All panels share the app process.</p>

      <h2 id="embedded-modules">Register a custom view or service</h2>
      <p>For the counter above, the host already has the AppKit button. When you add a <GuideLink id="extensions">custom module</GuideLink>, the Swift target must also include its factories. The checkout’s <a href="https://github.com/851-labs/foreign-views/tree/main/benchmarks/embedded">comparison project</a> shows a complete example with a <code>PanelMeasurement</code> target.</p>
      <p>From the checkout root, generate both sides of that project’s contract and check for stale output. These commands only generate or check files. Substitute your project’s path when adapting the example. In a starter, run <code>bun run modules --swift</code> from its root.</p>
      <Snippet>{`bun run modules --swift benchmarks/embedded
bun run modules --check --swift benchmarks/embedded`}</Snippet>
      <ol>
        <li>In the <a href="https://github.com/851-labs/foreign-views/blob/main/benchmarks/embedded/embedded.ts">panel entry</a>, pass <code>{`{ requires: requiredViews }`}</code> as the second argument to <code>embed</code>. Import the list from <code>foreign-views.generated.ts</code>. Use <code>requiredNative</code> for a contract that includes services.</li>
        <li>Make one <a href="https://github.com/851-labs/foreign-views/blob/main/benchmarks/embedded/Package.swift">Swift target per module</a>. Include the handwritten files and <code>ForeignViews.generated.swift</code> in that target. Keep the generated file out of the manifest’s <code>sources</code>. Link <code>ForeignViewsModules</code> and any <GuideLink id="module-packages">local library products</GuideLink> there.</li>
        <li>Link that target and <code>ForeignViewsEmbedded</code> to the app. Import both in the <a href="https://github.com/851-labs/foreign-views/blob/main/benchmarks/embedded/host/App.swift">Swift host</a>. With the bundled script URL in <code>script</code>, construct the program below. This fixture replies with a string.</li>
      </ol>
      <Snippet>{`let program = ForeignProgram<Int, String>(script: script) { registry in
    try PanelMeasurement.ForeignViewsBindings.install(in: registry)
}`}</Snippet>
      <p>Install each module once in the closure, qualified by its target name. The closure runs when a panel starts. Change the Swift identity to replace an existing panel’s registrations. Rebundle your entry and rebuild the host after changing the contract.</p>

      <h2 id="embedded-verify">Test a Swift host offscreen</h2>
      <p>From the SDK checkout, run the independent Swift consumer check. It creates a starter, generates both sets of bindings, links the vendored Swift package and tests the moved app after removing its source tree. Look for <code>Moved Swift host</code> and the action count.</p>
      <Snippet>bun run check swift-consumer</Snippet>
      <p>For your own verification executable, follow <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/src/Swatchbook.swift">Swatchbook’s entry point</a>. Set <code>FOREIGN_VIEWS_OFFSCREEN=1</code> for the test process. Check the flag before launching a scene. Swatchbook uses this branch inside its main entry point.</p>
      <Snippet>{`if OffscreenHost.isRequested {
    OffscreenHost.run(size: CGSize(width: 892, height: 650)) { Studio() }
} else {
    Swatchbook.main()
}`}</Snippet>
      <p>Pass <code>--check</code> when invoking Swatchbook’s executable directly so <code>Studio</code> runs its checks and closes the window. In your own app keep additional windows hidden and close the test window or terminate the process when the check finishes.</p>

      <h2 id="embedded-recovery">Recover a failed panel</h2>
      <p>The failure view receives <GuideLink id="api-swift-foreign-views-embedded-foreign-view-error"><code>ForeignViewError</code></GuideLink>. Fix the cause before retrying. A neighboring editor has its own context and can continue to accept messages.</p>
      <ul>
        <li><code>Expected one local .js program</code> means the program needs a local file URL ending in <code>.js</code>. Check target membership and the resource name. Bundle one UTF-8 script up to 16 MiB.</li>
        <li><code>Missing embedded view</code> means no panel registered. Check the <code>/embedded</code> import and call <code>embed</code> once at top level. Use <code>runApp</code> for a standalone window.</li>
        <li><code>Panel message does not match the Swift type</code> means decoding failed. Compare the value passed to <code>send</code> with the Swift reply type. Inputs and replies each have a 4 MiB limit.</li>
        <li><code>Native view schema mismatch</code> calls for rebuilding the script and Swift target from the same SDK version. For a missing component or service, recheck the generated contracts and the registration closure.</li>
      </ul>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsEmbeddedTests/EmbeddedTests.swift">Message, failure and retry tests</a> · <GuideLink id="api-cli-project">Project commands</GuideLink> · <GuideLink id="troubleshooting">Troubleshooting</GuideLink></p>
    </article>
  );
}
