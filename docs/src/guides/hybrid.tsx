import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Hybrid() {
  return (
    <article id="hybrid">
      <h1>Mix native views</h1>
      <p>Choose a root for the window, then add each control where it belongs. One view tree can contain AppKit controls, SwiftUI stacks, Metal surfaces and local WebKit content.</p>
      <h2 id="hosting">Cross a framework boundary</h2>
      <p>Save this as <code>Mixed.ts</code>. The outer column is an AppKit stack. It hosts a SwiftUI glass panel, which contains an AppKit button.</p>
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
      <Snippet>{`bun run dev Mixed.ts`}</Snippet>
      <p>An <code>NSHostingView</code> hosts each continuous SwiftUI subtree under AppKit. An <code>NSViewRepresentable</code> wraps an AppKit child under SwiftUI. The parent decides the available bounds. Each child owns drawing, input and cleanup. Give a scrollable child a size or flexible layout.</p>
      <h2 id="ordered-modifiers">Order modifiers</h2>
      <p>Each modifier wraps the preceding SwiftUI view. In <code>message.padding(8).background(0x124777)</code>, the background covers the padding. Reverse those calls to leave the padding outside. The <code>modifier(style)</code> method accepts the <GuideLink id="modifiers">shared style fields</GuideLink>.</p>
      <h2 id="drawing-local">Keep drawing native</h2>
      <p><GuideLink id="scope">Scope</GuideLink> uses <code>new MetalView(...)</code> from <code>@foreign-views/metal</code> in an AppKit pane. A retained <code>MTKView</code> handles rotation locally. The worker updates settings and receives the end of a drag. A nearby SwiftUI panel can host real AppKit controls without sending pixels through TypeScript.</p>
      <p>Only <GuideLink id="webview">WebView</GuideLink> creates a WebKit document. In <GuideLink id="lumen">Lumen</GuideLink> that document is a small editor. The animated artwork is a Metal view.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/hybrid.md">Hosting guide</a> · <GuideLink id="metal-input">Pointer interaction</GuideLink> · <GuideLink id="native-modules">Custom SwiftUI views</GuideLink></p>
    </article>
  );
}
