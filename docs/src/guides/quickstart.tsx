import { useContext } from "react";
import { CounterPreview } from "../components/CounterPreview";
import { Examples, Renderer } from "../components/Examples";
import { GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { Snippet } from "../components/Snippet";
import { useHydrated } from "../components/useHydrated";

function commands(renderer: "appkit" | "react" | "solid") {
  return `git clone https://github.com/851-labs/foreign-views.git
cd foreign-views
bun install --frozen-lockfile --ignore-scripts
bun run create-app ../MyCounter --${renderer}

cd ../MyCounter
bun install --ignore-scripts
bun run check
bun run dev`;
}

function CounterSource() {
  const { current } = useContext(Renderer);
  const ready = useHydrated();
  // A pasted page and the static reader show commands for all three projects.
  return <>
    {ready && <code data-markdown-ignore="">{current === "appkit" ? "src/App.ts" : "src/App.tsx"}</code>}
    <span hidden={ready}><code>src/App.ts</code> for TypeScript or <code>src/App.tsx</code> for React and Solid</span>
  </>;
}

export default function QuickStart() {
  return (
    <article id="quickstart">
      <h1>Your first app</h1>
      <p>Build and run a native macOS counter with TypeScript, React or Solid.</p>
      <p id="requirements">You’ll need macOS 26 or later, Xcode with Swift 6.2+ and the macOS 26 SDK, and <a href="https://bun.sh/">Bun</a>.</p>

      <h2 id="new-project">Create a project</h2>
      <p id="setup">Run one starter in a new folder. For the SDK checkout alone, run only the first three commands.</p>
      <Examples section="new-project" name="Starter" items={[
        { label: "TypeScript", code: commands("appkit") },
        { code: commands("react") },
        { code: commands("solid") },
      ]} />

      <h2 id="counter">Try the counter</h2>
      <div className="counter-exercise">
        <div>
          <p>Click <strong>Add one</strong> twice in MyCounter. The count should reach 2. Leave the window open as you edit <CounterSource />.</p>
          <GuideLink id="edit-counter">Try Fast Refresh <Icon name="arrowRight" /></GuideLink>
        </div>
        <CounterPreview />
      </div>

      <h2 id="edit-counter">Edit and test the button</h2>
      <ol>
        <li>Change <strong>Add one</strong> to <strong>Increment</strong> and save. <GuideLink id="refresh">Fast Refresh</GuideLink> updates the button in place. The count stays at <strong>2</strong>.</li>
        <li>In <code>tests/App.test.ts</code>, replace both occurrences of <strong>Add one</strong> with <strong>Increment</strong>. The test finds the button by its label.</li>
        <li>Press <kbd>Control</kbd> <kbd>C</kbd> in Terminal to stop the app. Run the <GuideLink id="api-cli-project--check">project check</GuideLink> again from <code>MyCounter/</code>.</li>
      </ol>
      <Snippet>bun run check</Snippet>
      <p>Expect a clean type check and one passing <GuideLink id="testing">headless test</GuideLink>. It presses the button in a fresh counter and checks that the label changes from 0 to 1 in a single update.</p>
      <p>How did the count survive your edit? Each starter saves it under the key <code>"count"</code>. <GuideLink id="appkit">AppKit</GuideLink> uses <code>createHotState</code>, <GuideLink id="react">React</GuideLink> uses <code>useHotState</code> and <GuideLink id="solid">Solid</GuideLink> uses <code>createHotSignal</code>.</p>

      <h2 id="bundle-counter">Build a local app</h2>
      <p>From <code>MyCounter/</code>, <GuideLink id="api-cli-project--build">build the app</GuideLink>, verify its signature and open it.</p>
      <Snippet>{`bun run build &&
  codesign --verify --deep --verbose=2 dist/MyCounter.app &&
  open dist/MyCounter.app`}</Snippet>
      <p>Look for <code>valid on disk</code> in Terminal and <strong>Increment</strong> under a fresh count of <strong>0</strong>. The signature is for local use. Follow <GuideLink id="shipping">Build a signed app</GuideLink> before distributing it.</p>
      <p>The <GuideLink id="api-cli-checkout--create-app">project generator</GuideLink> copies the SDK into <code>vendor/foreign-views</code>. Commit that folder and <code>bun.lock</code> so you can move MyCounter independently.</p>
    </article>
  );
}
