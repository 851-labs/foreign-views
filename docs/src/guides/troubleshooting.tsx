import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Troubleshooting() {
  return (
    <article id="troubleshooting">
      <h1>Troubleshooting</h1>
      <p>Find the first error in Terminal. Search this page for the part before a file path, control label or module name. Each entry gives a fix and a way to check it.</p>
      <p>First check which folder you’re in. The <GuideLink id="api-cli-checkout">SDK checkout</GuideLink> contains <code>apps/</code> and <code>packages/</code>. A <GuideLink id="api-cli-project">generated project</GuideLink> has <code>src/main.ts</code> and its own SDK in <code>vendor/foreign-views/</code>. Run commands in the checkout unless an entry says otherwise.</p>

      <h2 id="fix-startup">Start the app</h2>
      <dl>
        <dt>Directory already exists at</dt>
        <dd>The project generator needs a new directory. Pick an unused sibling name and retry <code>bun run create-app ../MyCounter2 --react</code>. Confirm that the new folder contains <code>src/main.ts</code> before following the <GuideLink id="starter-react">React setup</GuideLink> there.</dd>
        <dt>Missing entry</dt>
        <dd>The development runner resolves a short name under <code>apps/</code>. Check the absolute path in the error. For an existing file, pass the extension, as in <code>bun run dev ./apps/pulse/src/App.tsx</code>. Inside a generated project, run <code>bun run dev</code> with no target.</dd>
        <dt>Foreign Views ABI mismatch. Rebuild the native library.</dt>
        <dd>The loaded Swift library and the TypeScript encoder disagree about the protocol version. Stop the old process and check for a stale <code>FOREIGN_VIEWS_DEVELOPMENT_LIBRARY</code> override. Use the matching source tree. In the checkout, run the two checks below. The second rebuilds the library and exercises both renderers offscreen.</dd>
      </dl>
      <Snippet>{`bun tools/cli/schema.ts --check
bun run check inspector`}</Snippet>
      <p>If schema verification fails, reconcile the generated files with the <GuideLink id="extend">schema source</GuideLink> before rebuilding. For a generated project, restart its own <code>bun run dev</code>. Rebuilding the checkout leaves the project’s copy unchanged.</p>

      <h2 id="fix-render">Render a view</h2>
      <dl>
        <dt>Unsupported native view</dt>
        <dd>Check the name after the diagnostic. Use a capitalized <GuideLink id="controls">native component</GuideLink> imported from your renderer. In a Solid entry, put <code>/** @jsxImportSource @foreign-views/solid */</code> at the top and restart the dev runner. Confirm the control appears in the <GuideLink id="inspect-cli">Inspector tree</GuideLink>.</dd>
        <dt>Text cannot have both children and a binding</dt>
        <dd>Two sources provide text. Keep either the child or <code>{`<Text bind={step} />`}</code>. Format the value with <code>step.map</code> if needed. Run the <GuideLink id="testing-bindings">binding test</GuideLink> and check that only one property changed.</dd>
        <dt>Slider outside its range</dt>
        <dd>The minimum must be smaller than the maximum and the value must lie between them, including both ends. Defaults are 0 and 1. If the limits change, clamp the value in the same update. Test the minimum, maximum and first restored value.</dd>
        <dt>List keys must be unique</dt>
        <dd>Solid found two items with the same key. Return a stable item ID from <code>keyOf</code>. If IDs repeat across folders, include the folder ID too. Sort, filter and restore the list to check that <GuideLink id="row-state">row state</GuideLink> follows the item.</dd>
        <dt>List needs a rowHeight of at least one point</dt>
        <dd>Pass a finite height of at least 1, including any row gap. If a measurement starts at zero, wait for layout before mounting the list. Scroll to the last row and check its position.</dd>
      </dl>

      <h2 id="fix-input">Find a control or replay a timer</h2>
      <dl>
        <dt>Missing control</dt>
        <dd><code>app.control</code> looks up a mounted control by its exact label. Inspect <code>app.nodes().map(n =&gt; n.props.label)</code>. In Pulse, look up <strong>Pause</strong> after pressing <strong>Play</strong>. Use <code>app.labels()</code> for the text readouts. Rerun the <GuideLink id="testing-clock">playhead test</GuideLink>.</dd>
        <dt>Control belongs to a different test root</dt>
        <dd>A handle came from another mount. Resolve it on the app receiving the event. To simulate a <GuideLink id="testing-bindings">stale press</GuideLink>, save the handle and call <code>app.render</code> on that same root before dispatch.</dd>
        <dt>Cannot advance a clock during a callback</dt>
        <dd>A timer tried to move its own clock. Schedule the next task with <code>after</code> or <code>every</code> and advance time from the test body. Assert <code>clock.pending</code> is zero after cleanup.</dd>
        <dt>Expected a positive hot state version</dt>
        <dd>Use a positive safe integer such as <code>1</code>. If a value resets silently instead, check for duplicate keys or a changed version. Keep the same renderer and version while trying a <GuideLink id="hot-state">development remount</GuideLink>.</dd>
      </dl>

      <h2 id="fix-modules">Link a native module</h2>
      <p>Check a known module from the checkout. This command validates the existing files without rewriting them. Expect <code>apps/folio · FolioReader</code> in Terminal.</p>
      <Snippet>{`bun run modules --check apps/folio`}</Snippet>
      <dl>
        <dt>No foreign-views.json in</dt>
        <dd>Point the command at the app directory containing <GuideLink id="api-config-foreign-views">foreign-views.json</GuideLink>. It lists module directories relative to the app. Each directory contains a <GuideLink id="api-config-module">module.json</GuideLink>. In a generated project with modules, run <code>bun run modules --check</code> at the project root.</dd>
        <dt>Stale generated bindings at</dt>
        <dd>The declarations and generated files differ. Review the manifest edits and stop the development process. Run the regeneration command printed in the error, keeping <code>--swift</code> if present. In a generated project, use <code>bun run modules</code>. Rerun the check, review the diff and restart.</dd>
        <dt>Refusing to overwrite handwritten file</dt>
        <dd>The destination lacks the generator header. Preserve the file, move handwritten code to a separate module and update its imports. Generate again, then verify with <code>--check</code>. Adding a header to handwritten code allows a later run to overwrite it.</dd>
        <dt>Missing or incompatible native component</dt>
        <dd>Compare the component ID and version with the linked host. For an app module, <GuideLink id="module-build">regenerate and rebuild</GuideLink>. For a release-only <code>appkit.</code> failure, import the control explicitly or rebuild with <code>--all-native</code>. Check the same component in the rebuilt app.</dd>
        <dt>Open a window or embedded panel before calling</dt>
        <dd>The service has no active host. Start the call from a mounted view’s handler. In headless tests inject a fake service and <GuideLink id="testing-stale">check cancellation</GuideLink>. In the app, verify a reply before closing the window.</dd>
      </dl>

      <h2 id="fix-inspector">Connect the Inspector</h2>
      <dl>
        <dt>No inspectors. Launch with FOREIGN_VIEWS_INSPECT=1 bun run dev</dt>
        <dd>Start <code>bun run dev pulse --inspect</code> and keep the development window open. From another terminal in the checkout run <code>bun run inspect list</code>. It should list a process ID. A standalone build has no inspection socket.</dd>
        <dt>Choose --pid PID</dt>
        <dd>Several apps are listening. Pick the process ID printed for your target. For example, if it is 1234, run <code>bun run inspect tree --pid 1234 --limit 5</code>. Refresh the ID after restarting.</dd>
        <dt>No measured view at this point</dt>
        <dd>Wait for layout. Measure from the top left of the content area in points. At Pulse’s initial size <code>bun run inspect hit 150 170</code> should find the first Coral pad. Scrolled-out rows may have no bounds.</dd>
        <dt>Expected a recent input batch</dt>
        <dd>Press a pad in Pulse, then run <code>bun run inspect explain</code> immediately. If you see <code>Input batch is unavailable</code>, repeat the action and request the latest batch. Look for the pad’s ID in the <GuideLink id="inspect-trace">update trace</GuideLink>.</dd>
      </dl>

      <h2 id="fix-build">Build a preview or release</h2>
      <dl>
        <dt>Choose a .png output</dt>
        <dd>Supply a lowercase <code>.png</code> extension. Try <code>bun run snapshot pulse .build/snapshots/test.png</code> and look for the saved path.</dd>
        <dt>No snapshot for</dt>
        <dd>The temporary host exited early or timed out. Read the first compiler or startup error above this message. Confirm a Mac graphics session is available and try <GuideLink id="snapshots">a Pulse preview</GuideLink>. A capture delay only starts after the first successful native update.</dd>
        <dt>Expected src/main.ts or main.ts in</dt>
        <dd><code>--project</code> takes the project root. It looks for <code>src/main.ts</code> first, then <code>main.ts</code>. A development view alone does not provide it. Use <code>bun run build pulse</code> for the checkout demo or <code>bun run build</code> in a generated project. Verify the resulting bundle using the <GuideLink id="shipping">signing guide</GuideLink>.</dd>
      </dl>

      <h2 id="fix-upgrade">Upgrade a generated project</h2>
      <p>A starter copies the SDK into <code>vendor/foreign-views</code>. Keep the previous project intact until the updated one passes its checks. Record the SDK revision used for each build.</p>
      <dl>
        <dt><a href="https://github.com/851-labs/foreign-views/commit/299268e">299268e</a> and <a href="https://github.com/851-labs/foreign-views/commit/327b838">327b838</a></dt>
        <dd>SDK tests moved beside their owners. Update checkout test scripts to call <code>bun run test</code> or a focused path such as <code>bun test ./apps/pulse/tests</code>. A generated project still runs its own tests with <code>bun run check</code>.</dd>
        <dt><a href="https://github.com/851-labs/foreign-views/commit/c8f9cec">c8f9cec</a></dt>
        <dd>TypeScript package sources moved under <code>src/</code>. Use public package imports. Compare any hardcoded declaration paths in <code>tsconfig.json</code> with a fresh starter, including <code>vendor/foreign-views/packages/core/src/toolchain.d.ts</code>.</dd>
        <dt><a href="https://github.com/851-labs/foreign-views/commit/a2aed17">a2aed17</a></dt>
        <dd>Choose the matching starter when comparing projects. Each renderer has a counter and a <GuideLink id="reading-project">SwiftUI variant</GuideLink>. Add <code>--swiftui</code> for the latter to include the module declaration and generated bindings.</dd>
        <dt>Swift package path</dt>
        <dd>For a generated project, point custom build scripts and local Xcode dependencies at <code>vendor/foreign-views/packages/native</code>. Keep app modules in <code>src/native/</code> and the app manifest at the project root.</dd>
      </dl>
      <ol>
        <li>From the target SDK checkout, <GuideLink id="new-project">generate a sibling project</GuideLink> with the same renderer and SwiftUI option. Compare its <code>package.json</code>, <code>tsconfig.json</code>, <code>src/main.ts</code> and vendor tree with your project.</li>
        <li>Update the vendor sources, workspace dependencies and build scripts together. Preserve your app code and native declarations. In the updated project run <code>bun install --ignore-scripts</code> and regenerate any app modules.</li>
        <li>Run <code>bun run check</code> and <code>bun run build</code> in that project. Compare a representative interaction in development and in the new bundle before retiring the previous build.</li>
      </ol>
    </article>
  );
}
