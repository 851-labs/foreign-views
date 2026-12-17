import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Windows() {
  return (
    <article id="windows">
      <h1>Windows</h1>
      <p>Open a window that can shrink from 640 points to 360, then choose whether the development runner or your own entry point starts it. AppKit owns the window. React and Solid default to SwiftUI content, while plain TypeScript defaults to AppKit content.</p>

      <h2 id="window-options">Set a starting size and a minimum</h2>
      <p>After <GuideLink id="setup">setup</GuideLink>, save <code>Studio.tsx</code> at the root of the SDK checkout. The runner reads the named <GuideLink id="api-packages-core--WindowOptions"><code>windowOptions</code></GuideLink> export once at launch. The default export supplies the content.</p>
      <Snippet file="Studio.tsx">{`import { Text, VStack, type WindowOptions } from "@foreign-views/react";

export const windowOptions: WindowOptions = {
  title: "Studio",
  width: 640, height: 360,
  minWidth: 360, minHeight: 220,
  appearance: "dark", background: 0x171922,
};

export default function Studio() {
  return (
    <VStack align="leading" spacing={6} insetX={32} top={40}>
      <Text size={24} weight="bold">Studio</Text>
      <Text secondary>Ready to record</Text>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Studio.tsx`}</Snippet>
      <p>Drag the lower corner inward. The content stops shrinking at 360 × 220 points. Omit a minimum and that axis defaults to its starting size. If an options edit appears to do nothing, quit and relaunch. <GuideLink id="refresh">Fast Refresh</GuideLink> keeps the existing window.</p>

      <h2 id="window-chrome">Leave room for window controls</h2>
      <p>The title names the window and application menu. The transparent title bar hides its text, so the example draws its own heading. Content extends under the window buttons. Reserve space at the top left, especially when using <GuideLink id="api-packages-core--WindowOptions--trafficLights"><code>trafficLights: "inset"</code></GuideLink>.</p>
      <p>For a native toolbar and resizable columns, make <GuideLink id="api-components-split-view"><code>SplitView</code></GuideLink> the single root. Try the <GuideLink id="library-code">Library window</GuideLink> to add search and a sidebar. Use <GuideLink id="api-components-sidebar-item--onExpandedChange"><code>onExpandedChange</code></GuideLink> to remember which folders were open before a search.</p>

      <h2 id="run-app">Launch without a file watcher</h2>
      <p>Close the development window. Save this entry beside <code>Studio.tsx</code> and run the two commands from the same directory. The Swift build prepares the debug library. Bun then opens Studio once.</p>
      <Snippet file="Launch.tsx">{`import { launch } from "@foreign-views/core";
import { runApp } from "@foreign-views/react";
import Studio, { windowOptions } from "./Studio";

launch(() => runApp(windowOptions, <Studio />));`}</Snippet>
      <Snippet>{`swift build --package-path packages/native
bun Launch.tsx`}</Snippet>
      <p><GuideLink id="api-packages-core--launch"><code>launch</code></GuideLink> gives AppKit the main thread and runs the entry again in a Bun worker. Keep side effects inside the callback. React’s <GuideLink id="api-packages-react--runApp"><code>runApp</code></GuideLink> takes a node. The <GuideLink id="api-packages-appkit--runApp">plain TypeScript helper</GuideLink> takes a view builder and calls <code>launch</code> itself.</p>
      <p>For Solid, save <GuideLink id="counter-solid">SolidCounter.tsx</GuideLink> and this entry in the checkout root. After the same Swift build, run <code>bun LaunchSolid.ts</code>. <GuideLink id="api-packages-solid-dev--runSolid"><code>runSolid</code></GuideLink> compiles the TSX file and opens the counter.</p>
      <Snippet file="LaunchSolid.ts">{`import { launch } from "@foreign-views/core";
import { runSolid } from "@foreign-views/solid/dev";

await launch(() => runSolid("SolidCounter.tsx"));`}</Snippet>

      <h2 id="window-lifecycle">Update or close the window</h2>
      <p>Each process supports one window. Use <GuideLink id="api-packages-react--openWindow">React’s <code>openWindow</code></GuideLink> or <GuideLink id="api-packages-solid--openWindow">Solid’s <code>openWindow</code></GuideLink> when you need to choose the first render. Call <code>render</code> to replace its contents, <code>report(error)</code> to show a development diagnostic and <code>close()</code> to unmount and quit.</p>
      <p>If a Swift app already owns the window, <GuideLink id="embedded">embed a panel</GuideLink>. For a standalone release, <GuideLink id="shipping">build a signed app</GuideLink>.</p>
    </article>
  );
}
