import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Windows() {
  return (
    <article id="windows">
      <h1>Windows &amp; toolbars</h1>
      <p>Open a standalone Mac window, set its resize limits and put a working search field in the native toolbar. AppKit manages the window while your component supplies the content.</p>

      <h2 id="own-entry">Open a window from a file</h2>
      <p>After <GuideLink id="setup">setting up the SDK checkout</GuideLink>, save <code>Hello.tsx</code> at its root so Bun can resolve the workspace packages. The development runner reads the named <GuideLink id="api-packages-core--WindowOptions"><code>windowOptions</code></GuideLink> export at launch and renders the default component.</p>
      <Snippet file="Hello.tsx">{`import { Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Hello", width: 360, height: 220,
};

export default function Hello() {
  return (
    <VStack spacing={8}>
      <Text size={24} weight="bold">Hello, macOS</Text>
      <Text secondary>My first native view</Text>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Hello.tsx`}</Snippet>
      <p>Look for <strong>Hello, macOS</strong> in the new window. React and Solid default to SwiftUI content. Plain TypeScript defaults to AppKit content. The <GuideLink id="window-toolbar">toolbar example</GuideLink> also works as a standalone file.</p>

      <h2 id="window-options">Set a starting size and a minimum</h2>
      <p>Close Hello and save <code>Studio.tsx</code> beside it. Give the window a starting size of 640 × 360 points and set smaller minimums to make both dimensions resizable.</p>
      <Snippet file="Studio.tsx">{`import type { WindowOptions } from "@foreign-views/core";
import { Text, VStack } from "@foreign-views/swiftui/react";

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

      <h2 id="window-toolbar">Put search in the native toolbar</h2>
      <p>Close Studio and save <code>Find.tsx</code> at the checkout root. Use one <GuideLink id="api-components-split-view">SplitView</GuideLink> as the window root. Put the <GuideLink id="api-components-toolbar">Toolbar</GuideLink> and <GuideLink id="api-components-split-pane">SplitPane</GuideLink> directly inside it. AppKit turns the toolbar’s single <GuideLink id="api-components-text-field">TextField</GuideLink> into a native search field.</p>
      <Snippet file="Find.tsx">{`import { useState } from "react";
import { SplitPane, SplitView, Toolbar } from "@foreign-views/appkit/react";
import { Text, TextField } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Library", width: 620, height: 360, minWidth: 360, minHeight: 220,
};

export default function Find() {
  const [query, setQuery] = useState("");
  return (
    <SplitView>
      <Toolbar title="Library">
        <TextField label="Filter folders" value={query} onChange={setQuery} />
      </Toolbar>
      <SplitPane>
        <Text>{query || "All folders"}</Text>
      </SplitPane>
    </SplitView>
  );
}`}</Snippet>
      <Snippet>bun run dev Find.tsx</Snippet>
      <p>Press <kbd>⌘ F</kbd> and type <strong>Books</strong>. The content pane echoes each edit. Clear the field to see <strong>All folders</strong> again. Keep the same field mounted across edits so it keeps focus. AppKit manages the toolbar’s Liquid Glass appearance and moves commands into overflow as the window narrows.</p>
      <p>To filter folders, add the <GuideLink id="library-code">Library sidebar</GuideLink> before the content pane. For a second content column, give the first pane a starting width and let the last one fill the remaining space. See how <GuideLink id="mail-navigation">Mail aligns toolbar commands with its columns</GuideLink> or <GuideLink id="mail">run the Mail example</GuideLink>.</p>

      <h2 id="run-app">Launch without a file watcher</h2>
      <p>Close the development window. Use the entry for your renderer to open a window directly from Bun. Both examples use the same debug build of the Swift library.</p>

      <h3 id="launch-react">Launch a React component</h3>
      <p>Save this entry beside <code>Studio.tsx</code> in the checkout root. Build the library, then open Studio.</p>
      <Snippet file="Launch.tsx">{`import { launch } from "@foreign-views/core";
import { runApp } from "@foreign-views/react";
import Studio, { windowOptions } from "./Studio";

launch(() => runApp(windowOptions, <Studio />));`}</Snippet>
      <Snippet>{`bun run --cwd packages/native build
bun Launch.tsx`}</Snippet>
      <p><GuideLink id="api-packages-core--launch"><code>launch</code></GuideLink> gives AppKit the main thread and runs the entry again in a Bun worker. Keep side effects inside the callback. React’s <GuideLink id="api-packages-react--runApp"><code>runApp</code></GuideLink> takes a node. The <GuideLink id="api-packages-appkit--runApp">plain TypeScript helper</GuideLink> takes a view builder and calls <code>launch</code> itself.</p>

      <h3 id="launch-solid">Compile and launch a Solid entry</h3>
      <p>Save <GuideLink id="counter-solid">SolidCounter.tsx</GuideLink> and this entry in the checkout root. Run <code>bun run --cwd packages/native build</code> if you skipped the React example, then <code>bun LaunchSolid.ts</code>. <GuideLink id="api-packages-solid-dev--runSolid"><code>runSolid</code></GuideLink> compiles the TSX file and opens the counter.</p>
      <Snippet file="LaunchSolid.ts">{`import { launch } from "@foreign-views/core";
import { runSolid } from "@foreign-views/solid/dev";

await launch(() => runSolid("SolidCounter.tsx"));`}</Snippet>

      <h2 id="window-lifecycle">Update or close the window</h2>
      <p>Each process supports one window. Use <GuideLink id="api-packages-react--openWindow">React’s <code>openWindow</code></GuideLink> or <GuideLink id="api-packages-solid--openWindow">Solid’s <code>openWindow</code></GuideLink> when you need to choose the first render. Call <code>render</code> to replace its contents, <code>report(error)</code> to show a development diagnostic and <code>close()</code> to unmount and quit.</p>
      <p>If a Swift app already owns the window, <GuideLink id="embedded">embed a panel</GuideLink>. For a standalone release, <GuideLink id="shipping">build a signed app</GuideLink>.</p>
    </article>
  );
}
