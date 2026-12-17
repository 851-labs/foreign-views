import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function Inspector() {
  return (
    <article id="inspector">
      <h1>Inspect a running app</h1>
      <p>Follow a native input event to the code that handles it and the properties that change. Use the read-only <GuideLink id="inspect-demo">Inspector app</GuideLink> or query the same app from Terminal.</p>
      <h2 id="inspect-launch">Connect the Inspector to Pulse</h2>
      <p><strong>In the <GuideLink id="setup">SDK checkout</GuideLink></strong>, open two terminals. In the first, start the <GuideLink id="pulse">Pulse</GuideLink> demo with source locations and control labels enabled. Use sample data because labels can contain private text.</p>
      <Snippet>{`FOREIGN_VIEWS_INSPECT_LABELS=1 bun run dev pulse --inspect-sources`}</Snippet>
      <p>Keep Pulse open. In the second terminal, start the viewer.</p>
      <Snippet>{`bun run start inspector`}</Snippet>
      <p>Select <strong>Pulse · React</strong>, search for <strong>Tempo</strong> and select the slider. Drag it in Pulse. In the viewer, find the slider’s ID in the input event and the subsequent update to <code>value</code>. Pause polling to examine the properties and the source location in <code>apps/pulse/src/App.tsx</code>.</p>
      <p>To inspect GPU activity, start <GuideLink id="lumen">Lumen</GuideLink> with <code>bun run dev lumen --inspect</code> and select its Metal view.</p>
      <Screenshot name="Inspector" file="inspector-window.jpg" width={1680} height={1096}
        alt="The Inspector showing Lumen’s MetalView, native hierarchy, recent updates, and input events" />

      <h2 id="inspect-cli">Find a control from Terminal</h2>
      <p>Use the <GuideLink id="api-cli-checkout--inspect">inspect command</GuideLink> in the SDK checkout while Pulse is running. List the targets and look up the slider. With several targets running, pass <code>--pid</code> followed by the process ID to each query.</p>
      <Snippet>{`bun run inspect list
bun run inspect tree --kind slider --limit 10`}</Snippet>
      <p>Use <code>bun run inspect node</code> followed by a numeric ID for that control’s properties. To watch changes in a terminal, run the command below. Space pauses or resumes the display and <kbd>q</kbd> exits.</p>
      <Snippet>{`bun run inspect watch`}</Snippet>
      <dl>
        <dt>bridge</dt><dd>See packet bytes, command counts, changed IDs, property names, and encoding and native call times.</dd>
        <dt>frames</dt><dd>Measure the worker collecting and dispatching JavaScript event batches, including synchronous commits. This excludes AppKit waits and the native step. A Metal view with <code>onStats</code> can separately report its draw rate.</dd>
        <dt>events</dt><dd>See the input type, target node ID, source, and dispatch timing.</dd>
      </dl>
      <Snippet>{`bun run inspect bridge --json
bun run inspect frames
bun run inspect events --limit 5`}</Snippet>
      <p>For a typed client, import <code>listInspectors</code> and <code>request</code> from <GuideLink id="api-packages-core-inspect-client"><code>@foreign-views/core/inspect/client</code></GuideLink>.</p>
      <h2 id="inspect-trace">Trace a pad press to its source</h2>
      <p>With Pulse running at its original size, look up the first Coral pad. Coordinates are in points from the top left of the content area.</p>
      <Snippet>{`bun run inspect hit 150 170`}</Snippet>
      <p>Note the ID and the source location in <code>apps/pulse/src/App.tsx</code>. Press the first Coral pad once in Pulse. Before touching another control, ask for the most recent input batch.</p>
      <Snippet>{`bun run inspect explain`}</Snippet>
      <Screenshot name="Update trace" file="inspector-trace-window.jpg" width={1800} height={1174}
        alt="The native Inspector tracing a Pulse event to the changed nodes and update bytes" />
      <p>Find the same ID in the press event and the update to <code>selected</code>. The active count falls from 24 to 23 and the node stays mounted. The trace pairs an input batch with its synchronous commits. Later asynchronous work has its own timing. To repeat this check without clicking, run <GuideLink id="testing-native">the offscreen checks</GuideLink>.</p>
      <h2 id="inspect-access">Choose what your app exposes</h2>
      <p><strong>In your project</strong>, start the <GuideLink id="api-cli-project--dev">development host</GuideLink> with <code>bun run dev --inspect</code> or <code>FOREIGN_VIEWS_INSPECT=1 bun run dev</code>. Run the viewer or client from the SDK checkout. Inspection starts read-only over a local Unix socket for the current user. App strings start hidden. Inspection is off by default and disabled in standalone and production builds.</p>
      <p>Use <code>--inspect-sources</code> for relative filenames and positions on supported JSX elements. Plain TypeScript views can lack a location. Add <code>FOREIGN_VIEWS_INSPECT_LABELS=1</code> on the target to reveal control labels and the window title. Field contents, HTML, shader source and web messages stay hidden.</p>
      <p>For a local test fixture, the additional <code>FOREIGN_VIEWS_INSPECT_ACTIONS=1</code> flag allows the CLI to dispatch input to mounted controls. These actions call real app handlers. Use sample data. The viewer remains read-only. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/inspector.md">the inspector reference</a> for the commands and limits.</p>
      <p>If the target is missing or the trace is empty, <GuideLink id="fix-inspector">check the Inspector diagnostics</GuideLink>. Restart without inspection before <GuideLink id="performance">measuring performance</GuideLink>.</p>
    </article>
  );
}
