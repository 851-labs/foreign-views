import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Frameworks() {
  return (
    <article id="frameworks">
      <h1>React &amp; Solid</h1>
      <p>Write a native SwiftUI interface in JSX. React uses hooks and rerenders components. Solid tracks which expressions read each signal. Both produce the same native controls.</p>
      <p>Choose a <GuideLink id="starter-react">React starter</GuideLink> or a <GuideLink id="starter-solid">Solid starter</GuideLink>. Run <code>bun run dev</code> from <code>MyCounter/</code> to open the counter, then <GuideLink id="edit-counter">edit and test the button</GuideLink>. For plain TypeScript, try <GuideLink id="starter-appkit">AppKit</GuideLink>.</p>
      <h2 id="shared-core">One shared core</h2>
      <p>A click on <strong>Add one</strong> reaches the TypeScript <GuideLink id="api-components-button--onPress"><code>onPress</code></GuideLink> handler. Each renderer updates the counter, then <a href="https://github.com/851-labs/foreign-views/tree/main/packages/core">@foreign-views/core</a> sends one command to update the existing label. The core tracks native views, encodes property and child changes, dispatches events and powers inspection. It uses the same binary protocol for both renderers.</p>
      <p>Use a <GuideLink id="text-bindings">direct binding</GuideLink> for a label driven by an external source, such as a level meter. Give the binding sole control of that value. Keep changes to the view hierarchy in JSX.</p>
      <h2 id="react">React</h2>
      <p>Import the controls from <a href="https://github.com/851-labs/foreign-views/tree/main/packages/react">@foreign-views/react</a> and hooks from <code>react</code>. State updates schedule React renders. The reconciler identifies affected views and the core encodes their changes at commit time.</p>
      <p>The development runner uses React for a regular <code>.tsx</code> entry. The <GuideLink id="counter-react">React counter</GuideLink> reads <code>count</code> on each render. Use <code>useState</code> for ordinary component state and <GuideLink id="api-packages-react--useHotState"><code>useHotState</code></GuideLink> to <GuideLink id="draft-react">restore a draft</GuideLink> when a development edit remounts the component.</p>
      <p>Use stable keys when mapping lists. Return cleanup functions from <code>useEffect</code> for timers and subscriptions.</p>
      <h2 id="solid">Solid</h2>
      <p>Import components from <a href="https://github.com/851-labs/foreign-views/tree/main/packages/solid">@foreign-views/solid</a> and reactive primitives from <code>solid-js</code>. A component runs at setup. Reading <code>count()</code> in the <GuideLink id="counter-solid">Solid counter</GuideLink> subscribes that expression to the signal. Changes update the properties or children that depend on it.</p>
      <p>Put <code>/** @jsxImportSource @foreign-views/solid */</code> at the top of a Solid TSX entry. The <code>solid-js</code> import source also works. The dev runner selects the Solid compiler from the pragma, the <code>pulse-solid</code> target, or an explicit <code>--solid</code> flag. It compiles JSX for the native host and loads Solid’s client runtime. Use uppercase native components. Raw DOM tags are unsupported.</p>
      <p>Use <code>createSignal</code> for ordinary state and <GuideLink id="api-packages-solid--createHotSignal"><code>createHotSignal</code></GuideLink> to <GuideLink id="draft-solid">restore a draft</GuideLink> across a development remount. Read the signal inside the JSX expression. Saving <code>count()</code> in a constant during setup captures only the initial number.</p>
      <p>Use <code>createEffect</code> with <code>onCleanup</code> for subscriptions. Use <code>For</code> to iterate over objects by identity, or a <GuideLink id="row-state">windowed List</GuideLink> with stable IDs for larger collections.</p>
      <h2 id="compare">Compare Pulse</h2>
      <p>After <GuideLink id="setup">setup</GuideLink>, open two Terminal windows in the <code>foreign-views/</code> checkout. Run one command in each to open two versions of the same 16-step light sequencer.</p>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <Snippet>{`bun run dev pulse-solid`}</Snippet>
      <p>Click the first coral pad in each window. Both should drop from 24 to 23 active pads. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/src/App.tsx">React version</a> uses hooks and keyed rows. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse-solid/src/App.tsx">Solid version</a> uses a store for pads and a selector for the playhead.</p>
      <p>Run the comparison in the checkout root. It uses <GuideLink id="testing">headless tests</GuideLink> and a controlled clock to check both view trees, their update sizes and playback timing without opening windows.</p>
      <Snippet>{`bun test ./apps/pulse/tests`}</Snippet>
      <p>Try <GuideLink id="pulse">more edits</GuideLink> in both windows. Compare the React and Solid <GuideLink id="renderer-cost">benchmark</GuideLink> or use the <GuideLink id="inspector">Inspector</GuideLink> to see which native nodes change.</p>
    </article>
  );
}
