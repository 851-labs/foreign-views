import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function WebView() {
  return (
    <article id="webview">
      <h1>WebView</h1>
      <p>Use a <GuideLink id="api-components-web-view">WebView</GuideLink> for a self-contained HTML or SVG editor. Only this part of the window runs in WebKit. Neighboring buttons and labels remain native.</p>
      <h2 id="local-html">Local HTML</h2>
      <p>From the <GuideLink id="setup">prepared checkout</GuideLink>, run <code>bun run dev waveform</code> to open <GuideLink id="waveform">Waveform</GuideLink>. Toggle Harmonics or change the cycle count. SwiftUI handles the controls and WebKit displays the updated SVG with page scripts disabled.</p>
      <p>For a static chart, pass the markup as a string to <code>html</code>. Scripts are off by default. Set <code>interactive</code> to run trusted inline scripts and enable messages. Choose a height or use <code>grow</code> so the page has room to draw.</p>
      <h2 id="web-messages">Two-way messages</h2>
      <p>Save this file as <code>Hybrid.tsx</code> in the checkout root. React owns the count. The HTML button asks for one increment and waits for the new value.</p>
      <Snippet file="Hybrid.tsx">{`import { useState } from "react";
import { Text, VStack, WebView } from "@foreign-views/react";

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
        <dt>React to WebKit</dt><dd>Set a string <code>payload</code>. The page receives it as <code>event.detail</code> on a <code>foreignViews</code> event. The coordinator delivers the latest value when the page loads and skips repeated identical values.</dd>
        <dt>WebKit to React</dt><dd>Call <code>window.webkit.messageHandlers.foreignViews.postMessage</code> with a string. <code>onMessage</code> receives main-frame strings up to 65,536 UTF-8 bytes. Validate each message before updating state.</dd>
      </dl>
      <h2 id="web-lumen">Edit a curve in Lumen</h2>
      <p>Close the counter. On a Mac with Metal support, run <code>bun run dev lumen</code> from the checkout. Press Space to pause, then drag the middle point under <strong>Flow curve</strong>. The artwork changes even though the clock is stopped.</p>
      <ol>
        <li>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/curve.html">SVG editor</a> posts a string such as <code>2,0.875</code>. The zero-based index identifies the third point.</li>
        <li><a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/model.ts">readPoint</a> checks the field count, requires an integer index from 0 to 4 and clamps a finite level to the range 0–1.</li>
        <li><a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/src/App.tsx">Lumen</a> replaces that point, sends the curve and palette back as JSON and updates <GuideLink id="bindings">Metal uniform</GuideLink> 9. <strong>Reset curve</strong> restores the preset without rebuilding the document.</li>
      </ol>
      <p>Focus a point with the keyboard. Up and Down adjust it by one percentage point, Shift changes the step to ten, and Home and End jump to the limits. Each point exposes its own slider role, name and value to assistive technology.</p>

      <h2 id="web-lifecycle">Keep data separate from markup</h2>
      <p>Changing <code>html</code> or <code>interactive</code> reloads the document and loses page-local state. Keep the markup fixed when a drag or keyboard focus must survive an edit. Send data through <code>payload</code>, parse it in the page and use <code>textContent</code> for text. Accept only expected commands in <code>onMessage</code>.</p>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/LocalWebView.swift">WebKit adapter</a> uses a nonpersistent store, allows local document navigation, inline styles and data images, and blocks external resources. When the view unmounts, it stops loading, clears the navigation delegate and removes the message handler.</p>
      <p>If a button stays silent, check <code>interactive</code>, the exact name <code>foreignViews</code> and the message type. Objects and oversized strings are ignored. From the checkout, run this <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/tests/App.test.tsx">headless test</a> to check input validation and the resulting uniform change. It simulates the message without starting WebKit.</p>
      <Snippet>{`bun test ./apps/lumen/tests`}</Snippet>
    </article>
  );
}
