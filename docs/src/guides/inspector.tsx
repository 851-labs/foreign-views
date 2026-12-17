import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function Inspector() {
  return (
    <article id="inspector">
      <h1>Inspector</h1>
      <p>Inspect the native control hierarchy and the updates that reach Swift. Use the read-only macOS viewer or query the same running app from Terminal. Development builds support AppKit, React and Solid targets.</p>
      <h2 id="inspect-launch">Connect to an app</h2>
      <p>Run these commands from the <GuideLink id="setup">SDK checkout</GuideLink>. Opt in when starting a development target. Start with Pulse to trace a pad edit or a change to the tempo.</p>
      <Snippet>{`bun run dev pulse --inspect`}</Snippet>
      <p>The equivalent environment setting is <code>FOREIGN_VIEWS_INSPECT=1 bun run dev pulse</code>. Keep that window open. Start the native viewer from another terminal in the same checkout.</p>
      <Snippet>{`bun run start inspector`}</Snippet>
      <Screenshot name="Inspector" file="inspector-window.jpg" width={1680} height={1096}
        alt="The Inspector showing Lumen’s MetalView, native hierarchy, recent updates, and input events" />
      <p>Select Pulse and search for <code>slider</code>. Select the row, then change the tempo in Pulse. Follow the slider’s ID through the input events and resulting commits. Pause polling to examine one snapshot. For Metal statistics, try <code>bun run dev lumen --inspect</code>.</p>
      <h2 id="inspect-cli">Use the CLI</h2>
      <p>List targets and look up their slider controls. With several targets running, pass <code>--pid</code> followed by the process ID to each query.</p>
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
      <h2 id="inspect-trace">Trace a change</h2>
      <p>Stop the first development process with <kbd>Control</kbd> <kbd>C</kbd> and restart it with <code>bun run dev pulse --inspect-sources</code> to include local TSX locations. From a second terminal, look up the first Coral pad in the default window. Coordinates are in points from the top left of the content area.</p>
      <Snippet>{`bun run inspect hit 150 170`}</Snippet>
      <p>Note the ID and the source location in <code>apps/pulse/src/App.tsx</code>. Press the first Coral pad once in Pulse. Before touching another control, ask for the most recent input batch.</p>
      <Snippet>{`bun run inspect explain`}</Snippet>
      <Screenshot name="Update trace" file="inspector-trace-window.jpg" width={1800} height={1174}
        alt="The native Inspector tracing a Pulse event to the changed nodes and update bytes" />
      <p>Find the same ID in the press event and the update to <code>selected</code>. The active count falls from 24 to 23 and the node stays mounted. The trace pairs an input batch with its synchronous commits. Later asynchronous work has its own timing. To repeat this check without clicking, run <GuideLink id="testing-native">the offscreen checks</GuideLink>.</p>
      <h2 id="inspect-access">What’s visible</h2>
      <p>The target exposes a local Unix socket for the current user. Inspection is off by default and disabled in standalone and production builds. When enabled, it starts read-only with app strings hidden. Include <code>FOREIGN_VIEWS_INSPECT_LABELS=1</code> on the target to reveal control labels and its window title. Field contents, HTML, shader source, and web messages stay hidden.</p>
      <p>For a local test fixture, the additional <code>FOREIGN_VIEWS_INSPECT_ACTIONS=1</code> flag allows the CLI to dispatch input to mounted controls. These actions call real app handlers. Use sample data. The viewer remains read-only. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/inspector.md">the inspector reference</a> for the commands and limits.</p>
      <p>If the target is missing or the trace is empty, <GuideLink id="fix-inspector">check the Inspector diagnostics</GuideLink>.</p>
    </article>
  );
}
