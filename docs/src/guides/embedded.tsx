import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Embedded() {
  return (
    <article id="embedded">
      <h1>Embed in SwiftUI</h1>
      <p>Keep your existing Swift app, scenes and menus. Use <code>ForeignView</code> to mount a native panel built with TypeScript, React or Solid. Bun bundles the code once. JavaScriptCore runs the script in your app on a private queue for that panel. AppKit and SwiftUI still own the controls.</p>
      <h2 id="embedded-entry">Bundle a TypeScript panel</h2>
      <p>Save this as <code>Panel.ts</code> after <GuideLink id="setup">setup</GuideLink> or in an <GuideLink id="new-project">independent starter</GuideLink>. Call <code>embed</code> once. A press sends a delta to Swift. When Swift provides a new count the existing button changes its title.</p>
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
      <Snippet>{`bun run embed Panel.ts Resources/Panel.js`}</Snippet>
      <h2 id="swift-owner">Mount in an existing app</h2>
      <p>Add <a href="https://github.com/851-labs/foreign-views">Foreign Views</a> in Xcode as a Swift package and choose the <strong>ForeignViewsEmbedded</strong> product. Use the same revision as your TypeScript checkout. Put <code>Panel.js</code> in the app’s Copy Bundle Resources phase. Pass its local file URL to <code>PanelView</code>.</p>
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
      <Snippet>{`if let url = Bundle.main.url(forResource: "Panel", withExtension: "js") {
    PanelView(script: url)
}`}</Snippet>
      <p>Use small JSON values for input and replies. Input changes preserve the panel. Changing its identity or script URL creates a new tree. Disappearing panels drop late messages and stop timers. Swift can display an error and retry one failed panel while the rest of the app keeps working.</p>
      <h2 id="embedded-jsx">Use JSX for the same panel</h2>
      <p>Save one of these files and pass it to <code>bun run embed</code> in place of <code>Panel.ts</code>. Keep the output path and Swift view unchanged. The JSX adapters use the same native tree protocol.</p>
      <h3>ReactPanel.tsx</h3>
      <Snippet file="ReactPanel.tsx">{`import { Button } from "@foreign-views/react";
import { embed } from "@foreign-views/react/embedded";

embed<number, number>(({ input, send }) => (
  <Button label={"Count " + input} onPress={() => send(1)}/>
));`}</Snippet>
      <h3>SolidPanel.tsx</h3>
      <Snippet file="SolidPanel.tsx">{`/** @jsxImportSource @foreign-views/solid */
import { Button } from "@foreign-views/solid";
import { embed } from "@foreign-views/solid/embedded";

embed<number, number>(props => (
  <Button label={"Count " + props.input} onPress={() => props.send(1)}/>
));`}</Snippet>
      <h2 id="embedded-modules">Use custom controls</h2>
      <p>Run <code>bun run modules --swift benchmarks/embedded</code> for a complete example. The generator writes a TypeScript contract for the app and a Swift file in each module directory. Link <code>ForeignViewsModules</code> to each component target. Pass a registration closure to <code>ForeignProgram</code> and call the generated <code>ForeignViewsBindings.install(in:)</code> there.</p>
      <p>Only load trusted local code. The script environment offers timers, microtasks and basic logging. Move file access, networking and application menus into Swift. Use a <GuideLink id="windows">Bun window</GuideLink> if your TypeScript code needs Bun, Node, Inspector or Fast Refresh.</p>
      <p>Run these from the SDK checkout. The first two checks run offscreen. The last command opens windows and needs a dedicated display session.</p>
      <Snippet>{`bun run check:embedded
bun run check:swift-consumer
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench:embedded`}</Snippet>
      <p className="references"><GuideLink id="swatchbook">Swatchbook</GuideLink> · <a href="https://github.com/851-labs/foreign-views/blob/main/docs/embedded.md">Integration guide and measured costs</a> · <a href="https://github.com/851-labs/foreign-views/tree/main/benchmarks/embedded">Comparison project</a></p>
    </article>
  );
}
