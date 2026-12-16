import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Frameworks() {
  return (
    <article id="frameworks">
      <h1>React &amp; Solid</h1>
      <p>Choose how to manage state and update the view tree. Both renderers produce the same native SwiftUI controls and share one binary protocol.</p>
      <h2 id="shared-core">One shared core</h2>
      <p><a href="https://github.com/851-labs/foreign-views/tree/main/packages/core">@foreign-views/core</a> provides native node identities, property and child updates, event dispatch, the FFI bridge, and inspection. The core has no React or Solid dependency. Use one of its adapters to write an app in JSX.</p>
      <h2 id="react">React</h2>
      <p>Import the controls from <a href="https://github.com/851-labs/foreign-views/tree/main/packages/react">@foreign-views/react</a> and hooks from <code>react</code>. State updates schedule React renders. The reconciler identifies affected views and the core encodes their changes at commit time.</p>
      <p>Use stable keys when mapping lists. Return cleanup functions from <code>useEffect</code> for timers and subscriptions. The <GuideLink id="counter-react">React counter</GuideLink> reads state as <code>count</code>.</p>
      <h2 id="solid">Solid</h2>
      <p>Import components from <a href="https://github.com/851-labs/foreign-views/tree/main/packages/solid">@foreign-views/solid</a> and reactive primitives from <code>solid-js</code>. A component runs at setup. Reading <code>count()</code> in the <GuideLink id="counter-solid">Solid counter</GuideLink> subscribes that expression to the signal. Changes update the properties or children that depend on it.</p>
      <p>Put <code>/** @jsxImportSource @foreign-views/solid */</code> at the top of a Solid TSX entry. The <code>solid-js</code> import source also works. The dev runner selects the Solid compiler from the pragma, the <code>pulse-solid</code> target, or an explicit <code>--solid</code> flag. It compiles JSX for the native host and loads Solid’s client runtime. Use uppercase native components. Raw DOM tags are unsupported.</p>
      <p>Use <code>createEffect</code> with <code>onCleanup</code> for subscriptions. Use <code>For</code> to iterate over objects by identity, or a <GuideLink id="row-state">windowed List</GuideLink> with stable IDs for larger collections.</p>
      <h2 id="compare">Compare Pulse</h2>
      <p>Run the same 16-step light sequencer in two terminals. Both versions share a pattern and control layout. The React implementation uses hooks and keyed rows. The Solid version uses a store for individual pads and a selector for the playhead.</p>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <Snippet>{`bun run dev pulse-solid`}</Snippet>
      <p>Try <GuideLink id="pulse">the same edits</GuideLink> in both windows. Compare the React and Solid <GuideLink id="renderer-cost">benchmark</GuideLink> or use the <GuideLink id="inspector">Inspector</GuideLink> to see which native nodes change.</p>
    </article>
  );
}
