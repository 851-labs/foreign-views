import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Hybrid() {
  return (
    <article id="hybrid">
      <h1>Mix native views</h1>
      <p>Use a native AppKit button to change a SwiftUI label in a TypeScript app. Then connect a Metal canvas and a PDF reader to the same kinds of controls.</p>

      <h2 id="hosting">Who owns the window?</h2>
      <p>When your <GuideLink id="windows">TypeScript entry opens the window</GuideLink>, you can mix AppKit and SwiftUI directly. When a SwiftUI app already owns the window, <GuideLink id="embedded">embed a TypeScript panel</GuideLink> and let Swift manage its lifetime.</p>
      <p>After <GuideLink id="setup">setting up the SDK checkout</GuideLink>, save <code>Mixed.ts</code> at its root. An AppKit column hosts a <GuideLink id="api-packages-swiftui--HStack">SwiftUI stack</GuideLink> containing a label and an <GuideLink id="api-packages-appkit--NSButton">AppKit button</GuideLink>.</p>
      <Snippet file="Mixed.ts">{`import { column, NSButton } from "@foreign-views/appkit";
import { HStack, Text } from "@foreign-views/swiftui";

export const windowOptions = {
  title: "Mixed", width: 380, height: 220,
};

export default function Mixed() {
  const message = new Text("Ready");
  const button = new NSButton({
    title: "Confirm",
    onPress() { message.setText("Confirmed"); },
  });
  const bar = new HStack([message, button], { spacing: 12 });
  return column([bar.padding(12).glass()], { padding: 40 });
}`}</Snippet>
      <p>Run this from <code>foreign-views/</code>. In the window, click <strong>Confirm</strong>. The label changes from <strong>Ready</strong> to <strong>Confirmed</strong> because the callback calls <GuideLink id="api-packages-swiftui--Text--setText"><code>setText</code></GuideLink> on the existing SwiftUI label.</p>
      <Snippet>{`bun run dev Mixed.ts`}</Snippet>
      <p>An <code>NSHostingView</code> hosts each continuous SwiftUI subtree under AppKit. An <code>NSViewRepresentable</code> wraps an AppKit child under SwiftUI. If a table or canvas collapses, give it a height or room to grow. AppKit uses constraints and SwiftUI proposes sizes. A child without an intrinsic size needs a usable proposal.</p>

      <h2 id="ordered-modifiers">Choose where the padding goes</h2>
      <p>Each modifier wraps the preceding SwiftUI view. In <code>message.padding(8).background(0x124777)</code>, the background covers the padding. Reverse those calls to leave the padding outside. The <code>modifier(style)</code> method accepts the <GuideLink id="modifiers">shared style fields</GuideLink>.</p>

      <h2 id="mixing-views">Choose a view for each job</h2>
      <p>Keep controls and shared state in TypeScript. Hand the work that happens inside a canvas or document to the view that draws it.</p>
      <ul>
        <li><GuideLink id="lumen">Lumen</GuideLink> combines a local <GuideLink id="webview">WebView curve editor</GuideLink> with SwiftUI controls. Each change updates a <GuideLink id="metalview">Metal shader</GuideLink> behind them.</li>
        <li><GuideLink id="scope">Scope</GuideLink> uses an AppKit split view to arrange SwiftUI settings and a Metal surface. A <GuideLink id="native-modules">native module</GuideLink> adds a custom popover from the app’s Swift sources.</li>
        <li><GuideLink id="folio">Folio</GuideLink> keeps PDF pages in a <GuideLink id="module-controller">native controller</GuideLink> and sends just the current page and search results to its controls.</li>
      </ul>

      <h2 id="drawing-local">Follow a change in Scope</h2>
      <p>From the checkout root, open <GuideLink id="scope">Scope</GuideLink> on a Mac with Metal support. Select <strong>Halo</strong>, then change <strong>Ribbon width</strong>. The title should show Halo with a <strong>5 : 9</strong> ratio while the same knot changes thickness.</p>
      <Snippet>{`bun run dev scope`}</Snippet>
      <ol>
        <li>AppKit owns the split view and preset table. Selecting a row calls <code>onSelect</code> with the preset name.</li>
        <li>TypeScript updates two SwiftUI labels and calls <code>surface.set</code> with new <GuideLink id="bindings">shader uniforms</GuideLink>. The shader and the 19 strands stay mounted.</li>
        <li>The SwiftUI settings panel hosts an AppKit <code>NSSegmentedControl</code>. Changing the palette follows the same update path. <GuideLink id="metal-input">Drag input</GuideLink> stays on the Metal view until release.</li>
      </ol>
      <p>Compare <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/App.ts">Scope’s control wiring</a> with <GuideLink id="web-lumen">Lumen’s curve editor</GuideLink>. Lumen uses a local WebKit document for its five control points. Metal draws the artwork in both apps.</p>

      <h2 id="hybrid-folio">Keep a document in PDFKit</h2>
      <p>Close Scope and run the next command from the checkout. <GuideLink id="folio">Folio</GuideLink> opens its built-in guide. Press <kbd>⌘ F</kbd>, enter <code>current</code> and press Return to cycle through three matching pages. Press <kbd>⌘ L</kbd> to return keyboard focus to the PDF.</p>
      <Snippet>{`bun run dev folio`}</Snippet>
      <p>SwiftUI lays out the sidebar and toolbar. AppKit owns the search field. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/src/native/Reader.swift">PDFKit controller</a> keeps the document and file URL in Swift. TypeScript receives an opaque book ID, titles, page positions and small previews. Selecting a row sends <code>{`reader.command("show", { book, index })`}</code>. The controller checks the book ID before navigating, so a late click cannot jump inside a different document.</p>
      <p>Each page button exposes its title, selection and bookmark state. Its decorative thumbnail is hidden from accessibility. Keep the action itself reachable and label it even while a preview is loading.</p>

      <h2 id="hybrid-dispose">Cancel outstanding work</h2>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/src/model.ts">Folio model</a> aborts stale searches and ignores late results. <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/src/App.ts">The app</a> calls <code>library.dispose()</code> on hot disposal to cancel searches and thumbnails. When the native view unmounts, its controller removes observers and cancels pending loads and sheets.</p>
      <p>Run both checks from the checkout. The first exercises stable view identity, late replies and cancellation without a window. The second checks six thumbnails, search, focus and navigation in a hidden Folio window using only the sample document.</p>
      <Snippet>{`bun test ./apps/scope ./apps/folio
bun run check folio`}</Snippet>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsNativeTests/HybridTests.swift">Native teardown test</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/tests/App.test.ts">Folio tests</a> · <GuideLink id="native-modules">Add a native module</GuideLink> · <GuideLink id="shipping">Build a signed app</GuideLink></p>
    </article>
  );
}
