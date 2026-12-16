import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Windows() {
  return (
    <article id="windows">
      <h1>Windows</h1>
      <p>An AppKit window hosts either an AppKit or SwiftUI root. Use the development runner while editing an app, or call <code>runApp</code> directly to start it from TypeScript.</p>
      <h2 id="window-options">Window options</h2>
      <p>The development runner expects your entry to export a default component and a named <code>windowOptions</code> object. The host reads these options once at startup.</p>
      <Snippet file="Window options">{`import type { WindowOptions } from "@foreign-views/react";

export const windowOptions: WindowOptions = {
  title: "Studio",
  width: 960, height: 680,
  minWidth: 760, minHeight: 520,
  appearance: "dark",
  background: 0x101014,
};`}</Snippet>
      <dl>
        <dt>title</dt><dd>Required string used for the app menu and the window title. The native title bar hides the title text.</dd>
        <dt>width, height</dt><dd>Required positive dimensions of the content area in points.</dd>
        <dt>minWidth, minHeight</dt><dd>Minimum content dimensions in points. Each defaults to its initial dimension.</dd>
        <dt>appearance</dt><dd>Use <code>"light"</code> or <code>"dark"</code>. The default is light.</dd>
        <dt>background</dt><dd>Optional RGB number painted behind the view tree.</dd>
        <dt>host</dt><dd>Use <code>"appkit"</code> or <code>"swiftui"</code>. Plain TypeScript defaults to AppKit. React and Solid default to SwiftUI.</dd>
        <dt>requires</dt><dd>List required <GuideLink id="native-modules">native components</GuideLink> to check compiled capabilities at startup.</dd>
        <dt>trafficLights</dt><dd>Set <code>"inset"</code> to reposition the native window controls in a taller header.</dd>
      </dl>
      <p>The content extends under the title bar. Reserve room for the window controls at the top left when laying out headers.</p>
      <h2 id="run-app">Direct launch</h2>
      <p>Save <GuideLink id="counter-react">Counter.tsx</GuideLink> and this entry in the repository root. <code>launch</code> starts the native event loop on the main thread and runs your callback in a Bun worker.</p>
      <Snippet file="Launch.tsx">{`import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import Counter, { windowOptions } from "./Counter";

launch(() => runApp(windowOptions, createElement(Counter)));`}</Snippet>
      <p>Build the debug library before launching the script from the repo root.</p>
      <Snippet>{`swift build --package-path native
bun Launch.tsx`}</Snippet>
      <p>For Solid, save <GuideLink id="counter-solid">SolidCounter.tsx</GuideLink> and the following entry in the repository root. This script uses <code>runSolid</code> to compile and launch a TSX file without a watcher.</p>
      <Snippet file="LaunchSolid.ts">{`import { launch } from "@foreign-views/core";
import { runSolid } from "@foreign-views/solid/dev";

await launch(() => runSolid("SolidCounter.tsx"));`}</Snippet>
      <Snippet>{`swift build --package-path native
bun LaunchSolid.ts`}</Snippet>
      <h2 id="window-lifecycle">Window lifecycle</h2>
      <p><code>runApp</code> opens the window and renders the root. It accepts a React node for React or a view function for compiled Solid. Use <code>openWindow(options)</code> directly to control the first render.</p>
      <dl>
        <dt>render</dt><dd>Update the existing root with the selected renderer.</dd>
        <dt>report(error)</dt><dd>Display a diagnostic in the window. An empty string clears it.</dd>
        <dt>close()</dt><dd>Stop native event delivery, unmount the view, release the callback, and end the app.</dd>
      </dl>
      <p>The host supports one window per process. See the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/index.ts">core</a>, <a href="https://github.com/851-labs/foreign-views/blob/main/packages/react/src/index.ts">React</a>, and <a href="https://github.com/851-labs/foreign-views/blob/main/packages/solid/src/index.ts">Solid</a> entries.</p>
    </article>
  );
}
