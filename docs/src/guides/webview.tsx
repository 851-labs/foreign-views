import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function WebView() {
  return (
    <article id="webview">
      <h1>Web content</h1>
      <p>Put an HTML button in a native window and update a SwiftUI counter when it’s clicked. Only the document inside <GuideLink id="api-components-web-view">WebView</GuideLink> runs in WebKit.</p>

      <h2 id="web-messages">Send a message from HTML to React</h2>
      <p>After <GuideLink id="setup">setting up the SDK checkout</GuideLink>, save <code>Hybrid.tsx</code> at its root. React holds the count and passes it to <GuideLink id="api-packages-swiftui-react--WebView"><code>WebView</code></GuideLink>. The HTML button sends the string <code>add</code> and waits for React to return the new value.</p>
      <Snippet file="Hybrid.tsx">{`import { useState } from "react";
import { Text, VStack, WebView } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Hybrid", width: 340, height: 240,
};

const html = \`
  <style>body { text-align: center } button { font: menu }</style>
  <button type="button" id="add">Add one</button>
  <script>
    const button = document.getElementById("add");
    window.addEventListener("foreignViews", event => {
      button.textContent = "Add one · " + event.detail;
    });
    button.onclick = () => {
      window.webkit.messageHandlers.foreignViews.postMessage("add");
    };
  </script>
\`;

export default function Hybrid() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={12} insetX={24}>
      <Text size={32} digits>{count}</Text>
      <WebView html={html} height={60} interactive
        payload={String(count)}
        onMessage={message => {
          if (message === "add") setCount(n => n + 1);
        }} />
    </VStack>
  );
}`}</Snippet>
      <p>Start the app from the same directory. Press <strong>Add one</strong> twice. You should see <strong>2</strong> in SwiftUI and <strong>Add one · 2</strong> on the HTML button.</p>
      <Snippet>{`bun run dev Hybrid.tsx`}</Snippet>
      <dl>
        <dt>React to WebKit</dt><dd>Set a string <GuideLink id="api-components-web-view--payload"><code>payload</code></GuideLink>. The page receives it as <code>event.detail</code> on a <code>foreignViews</code> event. The coordinator delivers the latest value when the page loads and skips repeated identical values.</dd>
        <dt>WebKit to React</dt><dd>Call <code>window.webkit.messageHandlers.foreignViews.postMessage</code> with a string. <GuideLink id="api-components-web-view--onMessage"><code>onMessage</code></GuideLink> receives main-frame strings up to 65,536 UTF-8 bytes. Validate each message before updating state.</dd>
      </dl>
      <p>Turn off <GuideLink id="api-components-web-view--interactive"><code>interactive</code></GuideLink> and save. The HTML button still appears, but its script no longer runs. Enable it only for trusted content. Supply a height or <code>grow</code> so WebKit has room to draw.</p>

      <h2 id="local-html">Display a chart without scripts</h2>
      <p>Close the counter and run <code>bun run dev waveform</code> from the checkout root. In <GuideLink id="waveform">Waveform</GuideLink>, toggle Harmonics or change the cycle count. SwiftUI handles the controls and TypeScript supplies fresh SVG markup through <GuideLink id="api-components-web-view--html"><code>html</code></GuideLink>. WebKit displays it with scripts off, the default for a local document.</p>

      <h2 id="web-lumen">Edit a curve in Lumen</h2>
      <p>Close Waveform. On a Mac with Metal support, run <code>bun run dev lumen</code> from the checkout root to open <GuideLink id="lumen">Lumen</GuideLink>. Press Space to pause, then drag the middle point under <strong>Flow curve</strong>. The artwork changes even though the clock is stopped.</p>
      <ol>
        <li>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/curve.html">SVG editor</a> posts a string such as <code>2,0.875</code>. The zero-based index identifies the third point.</li>
        <li><a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/model.ts">readPoint</a> checks the field count, requires an integer index from 0 to 4 and clamps a finite level to the range 0–1.</li>
        <li><a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/App.tsx">Lumen</a> replaces that point, sends the curve and palette back as JSON and updates <GuideLink id="bindings">Metal uniform</GuideLink> 9. <strong>Reset curve</strong> restores the preset without rebuilding the document.</li>
      </ol>
      <p>Focus a point with the keyboard. Up and Down adjust it by one percentage point, Shift changes the step to ten, and Home and End jump to the limits. Each point exposes its own slider role, name and value to assistive technology.</p>

      <h2 id="web-lifecycle">Keep data separate from markup</h2>
      <p>Changing <code>html</code> or <code>interactive</code> reloads the document and loses page-local state. Keep the markup fixed when a drag or keyboard focus must survive an edit. Send data through <code>payload</code>, parse it in the page and use <code>textContent</code> for text. Accept only expected commands in <code>onMessage</code>.</p>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/LocalWebView.swift">WebKit adapter</a> uses a nonpersistent store, allows local document navigation, inline styles and data images, and blocks external resources. When the view unmounts, it stops loading, clears the navigation delegate and removes the message handler.</p>
      <p>For other renderers, use <GuideLink id="api-packages-swiftui-solid--WebView">Solid’s WebView</GuideLink> or <GuideLink id="api-packages-swiftui--WebView">the plain TypeScript constructor</GuideLink>. The <GuideLink id="mixing-views">native views guide</GuideLink> shows where to keep state when several surfaces share a window.</p>
      <p>If a button stays silent, check <code>interactive</code>, the exact name <code>foreignViews</code> and the message type. Objects and oversized strings are ignored. From the checkout, run this <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/tests/App.test.tsx">headless test</a> to check input validation and the resulting uniform change. It simulates the message without starting WebKit.</p>
      <Snippet>{`bun test ./apps/lumen/tests`}</Snippet>
    </article>
  );
}
