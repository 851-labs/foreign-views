import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function WebView() {
  return (
    <article id="webview">
      <h1>WebView</h1>
      <p>Embed a trusted local HTML document in a native stack. Only the <code>WebView</code> creates a WebKit page. Neighboring views keep their native behavior.</p>
      <h2 id="local-html">Local HTML</h2>
      <p>Run <code>bun run dev waveform</code> to open <GuideLink id="waveform">Waveform</GuideLink>. Toggle Harmonics or change the cycle count. SwiftUI handles the controls and WebKit displays the updated SVG with page scripts disabled.</p>
      <p>Pass a string to <code>html</code>. Scripts are off by default. Set <code>interactive</code> to run trusted inline scripts and enable messages. Choose a height or use <code>grow</code> so the page has room to draw.</p>
      <h2 id="web-messages">Two-way messages</h2>
      <p>Save <code>Hybrid.tsx</code> in the repository root and run <code>bun run dev Hybrid.tsx</code>. The native label and HTML button display the same count. Clicking the web button updates both through React.</p>
      <Snippet file="Hybrid.tsx">{`import { useState } from "react";
import { Text, VStack, WebView } from "@foreign-views/react";

export const windowOptions = {
  title: "Hybrid", width: 340, height: 240,
};

const html = \`
  <button id="add">Add one</button>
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
      <dl>
        <dt>React to WebKit</dt><dd>Set a string <code>payload</code>. The page receives it as <code>event.detail</code> on a <code>foreignViews</code> event. The coordinator delivers the latest value when the page loads and skips repeated identical values.</dd>
        <dt>WebKit to React</dt><dd>Call <code>window.webkit.messageHandlers.foreignViews.postMessage</code> with a string. <code>onMessage</code> receives main-frame strings up to 65,536 UTF-8 bytes. Validate each message before updating state.</dd>
      </dl>
      <h2 id="web-lifecycle">Document lifecycle</h2>
      <p>Keep <code>html</code> stable and use <code>payload</code> to send changing data. Changing the markup or <code>interactive</code> reloads the page. Each view uses a nonpersistent data store, restricts navigation to the local document, and blocks external resources. Inline styles and data images are supported.</p>
      <p>Inspect the <a href="https://github.com/851-labs/foreign-views/blob/main/native/Sources/ForeignViewsNative/LocalWebView.swift">WebKit adapter</a> or see <GuideLink id="lumen">Lumen’s curve editor</GuideLink>.</p>
    </article>
  );
}
