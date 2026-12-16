import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function Quickstart() {
  return (
    <article id="quickstart">
      <h1>Quickstart</h1>
      <p>Run a native macOS app from the Foreign Views checkout, edit a view, and build the bundled demos.</p>
      <h2 id="requirements">What you need</h2>
      <ul>
        <li>macOS 26 or later and Xcode with Swift 6.2 and the macOS 26 SDK or newer.</li>
        <li>Bun. The examples were tested with Bun 1.4.5 on Apple silicon.</li>
        <li>A Metal-capable Mac for Scope, Lumen, Relay and the graphics checks.</li>
      </ul>
      <p>Bun owns one window per process. You can also <GuideLink id="embedded">host panels in a SwiftUI app</GuideLink>. Bun resolves all six <code>@foreign-views</code> packages from the local workspaces in this checkout.</p>
      <h2 id="setup">Set up the repo</h2>
      <p>Clone <a href="https://github.com/851-labs/foreign-views">the repository</a> in Terminal or open your existing checkout.</p>
      <Snippet>{`git clone https://github.com/851-labs/foreign-views.git
cd foreign-views`}</Snippet>
      <p>From the repo root, install the pinned dependencies once.</p>
      <Snippet>{`bun install --frozen-lockfile --ignore-scripts`}</Snippet>
      <h2 id="new-project">Start an independent project</h2>
      <p>Run this once in the checkout. Choose a new directory. Use <code>--appkit</code> for plain TypeScript, <code>--react</code> for React or <code>--solid</code> for Solid.</p>
      <Snippet>{`bun run create-app ../MyCounter --appkit
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev`}</Snippet>
      <p>Click <strong>Add one</strong>, edit its caption in <code>App.ts</code> or <code>App.tsx</code> and save. The count survives the edit. Close the window and make a local bundle.</p>
      <Snippet>{`bun run build
open dist/MyCounter.app`}</Snippet>
      <p>Try a smaller build from the same source with <GuideLink id="jsc">system JavaScriptCore</GuideLink>. Both bundles can coexist.</p>
      <Snippet>{`bun run build --jsc
open dist/jsc/MyCounter.app`}</Snippet>
      <p>The project includes a headless test and the SDK source it uses in <code>vendor/foreign-views</code>. Commit that directory and your lockfile. You can move the project independently. The commands in the rest of this guide run in the original checkout.</p>
      <h2 id="reading-project">Try generated SwiftUI controls</h2>
      <p>Create a reading tracker in plain TypeScript. Add <code>--react</code> or <code>--solid</code> on the first line for JSX. The same three SwiftUI controls work in each version.</p>
      <Snippet>{`bun run create-app ../Reading --swiftui
cd ../Reading
bun install --ignore-scripts
bun run check
bun run dev`}</Snippet>
      <p>Use the Stepper to turn one page or press Return to advance by ten. Turn on <strong>Show pages left</strong> and edit the book title. The setting and page survive the edit.</p>
      <Screenshot name="Reading" file="reading-window.jpg" width={460} height={316}
        alt="The Long Crossing at 40 percent with native SwiftUI controls" />
      <p>The app uses <GuideLink id="module-initializers">generated initializers</GuideLink> with <GuideLink id="module-styles">SwiftUI modifiers</GuideLink>. Edit <code>native/module.json</code> to change the SwiftUI calls, run <code>bun run modules</code>, then restart.</p>
      <h2 id="run-native">Run an AppKit app</h2>
      <Snippet>{`bun run dev logbook`}</Snippet>
      <p>Type <strong>queue</strong> into <GuideLink id="logbook">Logbook</GuideLink> and choose Errors. Search and selection run against 100,000 local sample records. Open <GuideLink id="scope">Scope</GuideLink> in a second Terminal window to try SwiftUI and Metal.</p>
      <Snippet>{`bun run dev scope`}</Snippet>
      <h2 id="run-pulse">Run Pulse</h2>
      <p>Open the React version of <GuideLink id="pulse">Pulse</GuideLink> from the checkout.</p>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <p>To compare the same app in Solid, run this in a second terminal.</p>
      <Snippet>{`bun run dev pulse-solid`}</Snippet>
      <p>The development command builds the Swift package, opens one window, and watches the entry’s source files. Close the window or press <kbd>Control</kbd> <kbd>C</kbd> in Terminal to exit.</p>
      <h2 id="own-entry">Create your own entry</h2>
      <p>Save this React component as <code>Hello.tsx</code> in the repository root. The development runner reads the named <code>windowOptions</code> export and renders the default component.</p>
      <Snippet file="Hello.tsx">{`import { Text, VStack } from "@foreign-views/react";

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
      <p>Keep the entry inside this checkout so it can resolve the package. See <GuideLink id="windows">Windows</GuideLink> for a direct launch without the watcher.</p>
      <h2 id="build">Build the apps</h2>
      <p>Build all thirteen <GuideLink id="apps">apps</GuideLink> in the project root. For your own app with a <code>main.ts</code> entry, pass its directory to <code>bun run build --project</code>. See the <GuideLink id="module-build">module build</GuideLink> for an example.</p>
      <Snippet>{`bun run build:all`}</Snippet>
      <p>Twelve apps include Bun, the JavaScript dependencies and the Swift dynamic library. <GuideLink id="swatchbook">Swatchbook</GuideLink> links the SDK into a Swift app and loads local scripts with JavaScriptCore. Every bundle includes the <a href="https://github.com/851-labs/foreign-views/blob/main/LICENSE">Foreign Views MIT license</a>. The build uses ad hoc signing for local use. Distribution requires separate signing and notarization.</p>
      <h2 id="jsc">Choose a release runtime</h2>
      <p>Use Bun for development and for apps that call Node or Bun APIs. To ship a local interface with the system JavaScript engine, pass <code>--jsc</code>. Bun compiles the same entry into a script. A Swift executable runs it on a serial queue and keeps native views on the main thread.</p>
      <Snippet>{`bun run build pulse --jsc --open
bun run check:jsc`}</Snippet>
      <p>The smaller app lives in <code>.build/jsc</code>. It supports all three renderers, native components, menus, timers and Swift services. Open the window synchronously. For files or network access, use a <GuideLink id="module-services">Swift service</GuideLink> or keep the default Bun build. The JavaScriptCore context has no DOM.</p>
      <p>Bun and JavaScriptCore releases omit unused SwiftUI views, AppKit controls, window navigation, Metal and WebKit support. Development keeps the full host for hot reload. If you build components from raw names at runtime, add <code>--all-native</code>. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/standalone.md#what-ships-in-the-app">signed app size comparison</a>.</p>
      <p>For an existing SwiftUI application, use an <GuideLink id="embedded">embedded panel</GuideLink>. It shares the same JavaScript engine and keeps the enclosing window under Swift control.</p>
      <h2 id="snapshots">Save a window snapshot</h2>
      <p>The snapshot helper runs a temporary development host offscreen, saves its content as a PNG and closes the process. Your current app keeps focus. The preview includes native controls, SDK Metal surfaces, embedded WebKit views and PDF pages.</p>
      <Snippet>{`bun run snapshot pulse`}</Snippet>
      <p>The default path is <code>.build/snapshots/pulse.png</code>. To choose another location, pass a PNG path after the target name.</p>
      <Snippet>{`bun run snapshot pulse .build/snapshots/first-pattern.png`}</Snippet>
      <p>For an animated scene, use <code>FOREIGN_VIEWS_SNAPSHOT_DELAY=3</code> to wait three seconds after the first successful native commit. Use <GuideLink id="export">MetalView capture</GuideLink> for just the artwork.</p>
      <p>Offscreen previews omit the title bar and shadows. Glass effects can look different. For a composited screenshot in a dedicated desktop session, run <code>FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run snapshot pulse</code>. This explicitly brings the app to the foreground.</p>
      <h2 id="checks">Check your setup</h2>
      <p>Run <code>bun run test</code> for all package and app tests. To focus on one renderer, try <code>bun test ./packages/solid/tests</code>.</p>
      <p>Run <code>bun test ./apps/pulse/tests</code> to check the Pulse score and compare the two renderers. Import <code>mount</code> from <code>@foreign-views/react/testing</code> or <code>@foreign-views/solid/testing</code> to test a view without a window. Both use <code>@foreign-views/core/testing</code> to capture packets and commits. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/sdk.md#test-a-view-without-a-window">counter tests</a>.</p>
      <p><code>bun run check</code> verifies generated types, TypeScript, Bun tests, Swift tests and offscreen GPU frames. Use <code>check:appkit-refresh</code>, <code>check:refresh</code> or <code>check:solid-refresh</code> with <code>bun run</code> to test a live edit. <code>bun run check:bundles</code> checks signatures, licenses and launches outside the checkout.</p>
    </article>
  );
}
