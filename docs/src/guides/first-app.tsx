import { Examples } from "../components/Examples";
import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function FirstApp() {
  return (
    <article id="first-app">
      <h1>Your first app</h1>
      <p>Build a native Mac counter in plain TypeScript, React or Solid. Change its button while the app is running, test the edit without a window and sign a local app.</p>
      <p>After <GuideLink id="setup">setup</GuideLink>, <GuideLink id="new-project">start your own app</GuideLink> or try <GuideLink id="run-native">Logbook</GuideLink> and <GuideLink id="run-pulse">Pulse</GuideLink> in the checkout. If Swift already owns your window, follow <GuideLink id="embedded">Swatchbook’s embedded panels</GuideLink>.</p>
      <h2 id="requirements">What you need</h2>
      <ul>
        <li>macOS 26 or later and Xcode with Swift 6.2 and the macOS 26 SDK or newer.</li>
        <li>Bun. The examples were tested with Bun 1.4.5 on Apple silicon.</li>
        <li>A Metal-capable Mac for Scope, Lumen, Relay and the graphics checks.</li>
      </ul>
      <p>Check the active tools in any Terminal directory. These commands print the Bun, Swift and macOS SDK versions.</p>
      <Snippet>{`bun --version
xcrun swift --version
xcrun --sdk macosx --show-sdk-version`}</Snippet>
      <h2 id="setup">Set up the repo</h2>
      <p>From the folder where you keep projects, clone <a href="https://github.com/851-labs/foreign-views">the repository</a>. If you already have a checkout, open Terminal at its root.</p>
      <Snippet>{`git clone https://github.com/851-labs/foreign-views.git
cd foreign-views`}</Snippet>
      <p>Install the pinned dependencies once from <code>foreign-views/</code>. Bun links the six TypeScript packages without launching an app. A seventh SDK workspace, <code>@foreign-views/native</code>, holds the Swift runtime and its tests.</p>
      <Snippet>{`bun install --frozen-lockfile --ignore-scripts`}</Snippet>
      <h2 id="new-project">Start an independent project</h2>
      <p>Pick one renderer. Start in <code>foreign-views/</code> and make sure <code>../MyCounter</code> doesn’t exist yet. The <GuideLink id="api-cli-checkout--create-app">starter commands</GuideLink> create the project, switch into it, install dependencies and run the first test. Only <code>bun run dev</code> opens a window.</p>
      <Examples section="new-project" name="Starter" items={[
        {
          code: `bun run create-app ../MyCounter --appkit
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev`,
          after: <p>Use <GuideLink id="appkit">AppKit</GuideLink> for plain TypeScript. In <code>src/App.ts</code>, an <code>NSButton</code> updates an <code>NSTextField</code>. The counter reads <code>count.value</code> from <code>createHotState</code>.</p>,
        },
        {
          code: `bun run create-app ../MyCounter --react
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev`,
          after: <p>Use <GuideLink id="react">React</GuideLink> for JSX and hooks. In <code>src/App.tsx</code>, <code>useHotState</code> returns <code>count</code> and its setter. The component renders the current count in a SwiftUI text view.</p>,
        },
        {
          code: `bun run create-app ../MyCounter --solid
cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev`,
          after: <p>Use <GuideLink id="solid">Solid</GuideLink> for JSX and signals. In <code>src/App.tsx</code>, the first line selects the Solid compiler. The text expression reads <code>count()</code> and updates when the signal from <code>createHotSignal</code> changes.</p>,
        },
      ]} />
      <p>The first run compiles the Swift host. Look for a window showing <strong>0</strong> above an <strong>Add one</strong> button. Bun owns one window per process. Leave the command running.</p>
      <h2 id="edit-counter">Edit and test the counter</h2>
      <ol>
        <li>Click <strong>Add one</strong> twice. The counter should read <strong>2</strong>.</li>
        <li>In <code>MyCounter/src/App.ts</code> or <code>MyCounter/src/App.tsx</code>, replace <strong>Add one</strong> with <strong>Increment</strong> and save. <GuideLink id="refresh">Fast Refresh</GuideLink> updates the button in the same window. The count stays at <strong>2</strong>.</li>
        <li>Replace both occurrences of <strong>Add one</strong> in <code>tests/App.test.ts</code> too. The test uses the caption to find the button. Close the window or press <kbd>Control</kbd> <kbd>C</kbd> in Terminal.</li>
      </ol>
      <p>Run the <GuideLink id="api-cli-project--check">project check</GuideLink> again from <code>MyCounter/</code>.</p>
      <Snippet>{`bun run check`}</Snippet>
      <p>Expect a clean type check and one passing <GuideLink id="testing">headless test</GuideLink>. It presses the button in a fresh counter, checks that the label changes from 0 to 1 in one update command and checks for errors. If the test cannot find the button, compare both captions or <GuideLink id="troubleshooting">troubleshoot the setup</GuideLink>.</p>
      <h2 id="bundle-counter">Build a signed local app</h2>
      <p>Stay in <code>MyCounter/</code>. The <GuideLink id="api-cli-project--build">project build</GuideLink> uses <code>src/main.ts</code> as its entry and signs the bundle locally. Verify the signature, then launch the app.</p>
      <Snippet>{`bun run build
codesign --verify --deep --verbose=2 dist/MyCounter.app
open dist/MyCounter.app`}</Snippet>
      <p>Look for <code>valid on disk</code> in Terminal and <strong>Increment</strong> below a fresh count of <strong>0</strong> in the app. The ad hoc signature is for local use. See <GuideLink id="shipping">shipping a Mac app</GuideLink> before distributing it.</p>
      <p>Quit the app. To try a smaller build from the same folder, use <GuideLink id="jsc">system JavaScriptCore</GuideLink>. The second command opens that build. Both bundles can coexist.</p>
      <Snippet>{`bun run build --jsc
open dist/jsc/MyCounter.app`}</Snippet>
      <p>The project includes the SDK source in <code>vendor/foreign-views</code>. See the <GuideLink id="api-cli-project">starter scripts</GuideLink> for commands available in this folder. Commit that directory and your lockfile so you can move the project independently.</p>
      <h2 id="reading-project">Try generated SwiftUI controls</h2>
      <p>Open a new Terminal in the original <code>foreign-views/</code> checkout. This optional project uses plain TypeScript with SwiftUI. Add <code>--react</code> or <code>--solid</code> on the first line for JSX. The commands switch into <code>Reading/</code>, check the project and open the tracker.</p>
      <Snippet>{`bun run create-app ../Reading --swiftui
cd ../Reading
bun install --ignore-scripts
bun run check
bun run dev`}</Snippet>
      <p>The tracker starts at page 48 of 120. Use the Stepper to turn one page or press Return to advance by ten. Turn on <strong>Show pages left</strong> and edit the book title in <code>src/App.ts</code> or <code>src/App.tsx</code>. The setting and page survive the edit.</p>
      <Screenshot name="Reading" file="reading-window.jpg" width={460} height={316}
        alt="The Long Crossing at 40 percent with native SwiftUI controls" />
      <p>The app uses <GuideLink id="module-initializers">generated initializers</GuideLink> with <GuideLink id="module-styles">SwiftUI modifiers</GuideLink>. After editing <code>src/native/module.json</code>, stop the app, run <code>bun run modules</code> in <code>Reading/</code> to regenerate TypeScript, then restart with <code>bun run dev</code>.</p>
      <h2 id="run-native">Run an AppKit app</h2>
      <p>For the rest of this guide, run the <GuideLink id="api-cli-checkout">checkout commands</GuideLink> in <code>foreign-views/</code>. This command opens the native Logbook window and watches its source files.</p>
      <Snippet>{`bun run dev logbook`}</Snippet>
      <p>Type <strong>queue</strong> into <GuideLink id="logbook">Logbook</GuideLink> and choose <strong>Errors</strong>. Search and selection run against 100,000 local sample records. In <code>apps/logbook/src/App.ts</code>, change the <strong>Details</strong> label to <strong>Record details</strong> and save. The new label should appear with your search and filter intact.</p>
      <p>Close the window. Run the tests and build a signed <code>Logbook.app</code> in the checkout root. Both commands run without opening the app.</p>
      <Snippet>{`bun test ./apps/logbook/tests
bun run build logbook`}</Snippet>
      <p>To see SwiftUI and Metal in the same window, open <GuideLink id="scope">Scope</GuideLink> from the checkout.</p>
      <Snippet>{`bun run dev scope`}</Snippet>
      <h2 id="run-pulse">Run Pulse</h2>
      <p>Open the React version of <GuideLink id="pulse">Pulse</GuideLink> from the checkout.</p>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <p>To compare the same app in Solid, open a second Terminal in the checkout.</p>
      <Snippet>{`bun run dev pulse-solid`}</Snippet>
      <p>Each command builds the Swift package and opens a 16-step sequencer. Try <GuideLink id="try-refresh">editing the subtitle</GuideLink> in both versions while they play. Keep the labels identical for the comparison test. Close the windows or press <kbd>Control</kbd> <kbd>C</kbd> in each Terminal to exit.</p>
      <p>From the checkout, test both renderers without a window, then build the signed <code>Pulse React.app</code> in the checkout root. Use <code>bun run build pulse-solid</code> for <code>Pulse Solid.app</code>. Neither build launches the app.</p>
      <Snippet>{`bun test ./apps/pulse/tests
bun run build pulse`}</Snippet>
      <p>To build and open the app in one command, use <code>bun run start</code>. It opens Pulse React by default. For Solid, use <code>bun run start pulse-solid</code>.</p>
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
      <p>Look for <strong>Hello, macOS</strong> in the new window. Keep the entry inside this checkout so it can resolve the package. See <GuideLink id="windows">Windows</GuideLink> for a direct launch without the watcher.</p>
      <h2 id="build">Build the apps</h2>
      <p>Run this from <code>foreign-views/</code> to build all thirteen <GuideLink id="apps">apps</GuideLink> in the checkout root without launching them. For your own app with a <code>src/main.ts</code> entry, pass its directory to <code>bun run build --project</code>. See the <GuideLink id="module-build">module build</GuideLink> for an example.</p>
      <Snippet>{`bun run build --all`}</Snippet>
      <p>Twelve apps include Bun, the JavaScript dependencies and the Swift dynamic library. <GuideLink id="swatchbook">Swatchbook</GuideLink> links the SDK into a Swift app and loads local scripts with JavaScriptCore. Every bundle includes the <a href="https://github.com/851-labs/foreign-views/blob/main/LICENSE">Foreign Views MIT license</a>. The build uses ad hoc signing for local use. Distribution requires separate signing and notarization.</p>
      <h2 id="jsc">Choose a release runtime</h2>
      <p>Use Bun for development and for apps that call Node or Bun APIs. To ship a local interface with the system JavaScript engine, pass <code>--jsc</code>. Bun compiles the same entry into a script. A Swift executable runs it on a serial queue and keeps native views on the main thread.</p>
      <p>In the checkout, build and open Pulse React. The separate check builds and verifies the supported JavaScriptCore apps offscreen.</p>
      <Snippet>{`bun run build pulse --jsc --open`}</Snippet>
      <Snippet>{`bun run check jsc`}</Snippet>
      <p>The smaller app lives in <code>.build/jsc</code>. It supports all three renderers, native components, menus, timers and Swift services. Open the window synchronously. For files or network access, use a <GuideLink id="module-services">Swift service</GuideLink> or keep the default Bun build. The JavaScriptCore context has no DOM.</p>
      <p>Bun and JavaScriptCore releases omit unused SwiftUI views, AppKit controls, window navigation, Metal and WebKit support. Development keeps the full host for hot reload. If you build components from raw names at runtime, add <code>--all-native</code>. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/standalone.md#what-ships-in-the-app">signed app size comparison</a>.</p>
      <p>For an existing SwiftUI application, use an <GuideLink id="embedded">embedded panel</GuideLink>. It shares the same JavaScript engine and keeps the enclosing window under Swift control.</p>
      <h2 id="snapshots">Save a window snapshot</h2>
      <p>From the checkout, run a temporary development host offscreen. It saves the window content as a PNG and closes. Your current app keeps focus. The preview includes native controls, SDK Metal surfaces, embedded WebKit views and PDF pages.</p>
      <Snippet>{`bun run snapshot pulse`}</Snippet>
      <p>The default path is <code>.build/snapshots/pulse.png</code>. To choose another location, pass a PNG path after the target name.</p>
      <Snippet>{`bun run snapshot pulse .build/snapshots/first-pattern.png`}</Snippet>
      <p>For an animated scene, use <code>FOREIGN_VIEWS_SNAPSHOT_DELAY=3</code> to wait three seconds after the first successful native commit. Use <GuideLink id="export">MetalView capture</GuideLink> for just the artwork.</p>
      <p>Offscreen previews omit the title bar and shadows. Glass effects can look different. For a composited screenshot in a dedicated desktop session, run <code>FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run snapshot pulse</code>. This explicitly brings the app to the foreground.</p>
      <h2 id="checks">Check your setup</h2>
      <p>In <code>foreign-views/</code>, run <code>bun run test</code> for the package, app and tool tests. To focus on one renderer, try <code>bun test ./packages/solid/tests</code>. Both run without foreground windows.</p>
      <p>Run <code>bun test ./apps/pulse/tests</code> to check the Pulse score and compare the two JSX renderers. For a <GuideLink id="testing">headless test</GuideLink>, import <code>mount</code> from <code>@foreign-views/appkit/testing</code>, <code>@foreign-views/react/testing</code> or <code>@foreign-views/solid/testing</code>. Each uses <code>@foreign-views/core/testing</code> to capture packets and commits. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/sdk.md#test-a-view-without-a-window">counter tests</a>.</p>
      <p>Run <GuideLink id="api-cli-checks--check-coverage"><code>bun run check coverage</code></GuideLink> to measure package line coverage across the Bun and Swift suites. Add <code>--ts</code> to measure TypeScript alone. Every executable package line must run.</p>
      <p><code>bun run check</code> includes coverage, generated types, TypeScript, offscreen GPU frames and signed app size checks. See all suites with <code>bun run check --list</code>. Use <code>bun run check appkit-refresh</code>, <code>bun run check refresh</code> or <code>bun run check solid-refresh</code> to test a live edit. <code>bun run check bundles</code> checks signatures, licenses and launches outside the checkout.</p>
    </article>
  );
}
