import { Examples } from "../components/Examples";
import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Overview() {
  return (
    <article id="overview">
      <div className="hero">
        <h1>Foreign Views</h1>
        <p>Build native macOS apps in TypeScript with AppKit, React or Solid.</p>
        <div className="actions"><GuideLink id="quickstart">Quickstart</GuideLink><GuideLink id="api">API reference</GuideLink></div>
      </div>

      <h2 id="counter">Your first window</h2>
      <p>Start with a native AppKit button, or use JSX and let SwiftUI draw the controls. After <GuideLink id="setup">setup</GuideLink>, save one version in the repository root and run the command below it.</p>
      <Examples section="counter" name="Counter">
        <>
          <p>Save as <code>AppKitCounter.ts</code>.</p>
          <Snippet file="AppKitCounter.ts">{`import {
  column, createHotState, NSButton, NSTextField,
} from "@foreign-views/appkit";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const count = createHotState("count", 0);
  const label = new NSTextField({
    text: String(count.value), size: 40, weight: "bold",
  });
  const add = new NSButton({
    title: "Add one",
    onPress() { label.stringValue = String(++count.value); },
  });
  return column([label, add], {
    align: "center", spacing: 18, padding: 48,
  });
}`}</Snippet>
          <Snippet>{`bun run dev AppKitCounter.ts`}</Snippet>
        </>
        <>
          <p>Save as <code>Counter.tsx</code>.</p>
          <Snippet file="Counter.tsx">{`import { useState } from "react";
import { Button, Text, VStack } from "@foreign-views/react";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}`}</Snippet>
          <Snippet>{`bun run dev Counter.tsx`}</Snippet>
        </>
        <>
          <p>Save as <code>SolidCounter.tsx</code>.</p>
          <Snippet file="SolidCounter.tsx">{`/** @jsxImportSource @foreign-views/solid */
import { createSignal } from "solid-js";
import { Button, Text, VStack } from "@foreign-views/solid";

export const windowOptions = {
  title: "Counter · Solid", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count()}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}`}</Snippet>
          <Snippet>{`bun run dev --solid SolidCounter.tsx`}</Snippet>
        </>
      </Examples>
      <p>Click <strong>Add one</strong> a few times. Change the button label in the file and save. <GuideLink id="refresh">Fast Refresh</GuideLink> updates compatible edits in the same window.</p>

      <p>Next, <GuideLink id="mail-guide">build a Mail sidebar</GuideLink> that remembers which folders you opened, or <GuideLink id="apps">find an example app</GuideLink> by renderer and feature. Look up <GuideLink id="api-appkit-ns-button">NSButton</GuideLink> and <GuideLink id="api-components-button">Button</GuideLink> to compare how each handles clicks.</p>

      <h2 id="native-rendering">How it renders</h2>
      <p>Bun runs your TypeScript in a worker. All three versions use <GuideLink id="shared-core">@foreign-views/core</GuideLink> to send changed properties and child ranges to Swift through <code>bun:ffi</code>, Bun’s foreign function interface. AppKit creates the window. AppKit and SwiftUI handle layout, focus, accessibility and drawing for their respective controls.</p>
      <p>The counter uses no DOM. The native button sends its event to your <code>onPress</code> handler in Bun. The AppKit version updates an <code>NSTextField</code>. The React and Solid versions send a 20-byte patch to change a SwiftUI label from 0 to 1. <GuideLink id="button-event">Follow the event through the bridge</GuideLink>.</p>

      <h2 id="mixing-views">Mixing views</h2>
      <p>Put a <GuideLink id="metalview">MetalView</GuideLink> behind SwiftUI controls for GPU graphics, or add a <GuideLink id="webview">WebView</GuideLink> for a local HTML editor. Your app can share state among all three kinds of view. <GuideLink id="lumen">Lumen</GuideLink> uses all three to turn an editable curve into the artwork at the top of this page. <GuideLink id="scope">Scope</GuideLink> hosts SwiftUI and Metal in an AppKit split view, with a <GuideLink id="native-modules">custom popover</GuideLink> compiled from the app’s Swift files.</p>
      <p>See the <a href="https://github.com/851-labs/foreign-views/blob/main/ROADMAP.md">Foreign Views roadmap</a> for current priorities, proposed experiments and shipped features.</p>
    </article>
  );
}
