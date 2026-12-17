import { GuideLink } from "../components/GuideLink";
import { Playground } from "../components/Playground";
import { Snippet } from "../components/Snippet";

export default function QuickStart() {
  return (
    <article id="quickstart">
      <h1>Quick start</h1>
      <p>Foreign Views lets you build native macOS apps in TypeScript. Use AppKit directly or write React and Solid components that render with SwiftUI.</p>
      <Playground />

      <h2 id="run-spring">Run the spring playground</h2>
      <p>You’ll need a Mac running macOS 26 or later, Xcode with Swift 6.2 or newer, and <a href="https://bun.sh/">Bun</a>. Open Terminal and run these commands.</p>
      <Snippet>{`git clone https://github.com/851-labs/foreign-views.git
cd foreign-views
bun install --frozen-lockfile --ignore-scripts
bun run dev docs/playground/Spring.tsx`}</Snippet>
      <p>Drag the orange puck and let go. Click <strong>Replay</strong> to pull the spring back and release it again. The preview above runs in your browser. On the Mac, <a href="https://github.com/851-labs/foreign-views/blob/main/docs/playground/native/SpringStage.swift">SpringStage.swift</a> draws the spring and handles the drag in SwiftUI.</p>

      <h2 id="explore-playground">Explore the code</h2>
      <p>Open <a href="https://github.com/851-labs/foreign-views/blob/main/docs/playground/Spring.tsx">Spring.tsx</a>. The React button increments a counter on each click. The <GuideLink id="native-modules">native view</GuideLink> responds to the new value and runs the animation without sending every frame through JavaScript.</p>
      <p>In <code>Spring.tsx</code>, replace <strong>Replay</strong> with <strong>Release</strong> in both the <code>label</code> prop and the button’s <code>Text</code>. Save the file. <GuideLink id="refresh">Fast Refresh</GuideLink> updates the button in the open window. Changes to the Swift implementation require a rebuild.</p>

      <h2 id="try-headless">Try it headless</h2>
      <p>From the checkout root, capture a frame without taking focus. The snapshot command starts a separate window offscreen, saves its contents and closes it.</p>
      <Snippet>{`bun run snapshot docs/playground/Spring.tsx .build/spring.png`}</Snippet>
      <p>Open <code>.build/spring.png</code> to see the result. To test the way a button changes state without drawing anything, follow the <GuideLink id="testing">testing guide</GuideLink>.</p>

      <h2 id="choose-start">Choose a starting point</h2>
      <ul>
        <li><GuideLink id="first-app">Create your first app</GuideLink> in a new directory, then test and sign it.</li>
        <li><GuideLink id="counter-guide">Compare a counter</GuideLink> in AppKit, React and Solid.</li>
        <li><GuideLink id="mail-guide">Build a Mail sidebar</GuideLink> with nested folders, search and native menus.</li>
        <li><GuideLink id="apps">Explore the examples</GuideLink> or <GuideLink id="api">look up an API</GuideLink>.</li>
      </ul>
    </article>
  );
}
