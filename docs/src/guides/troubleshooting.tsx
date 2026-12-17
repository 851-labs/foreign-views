import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Troubleshooting() {
  return (
    <article id="troubleshooting">
      <h1>Troubleshooting</h1>
      <p>Find the first error in Terminal. Search for the words before the file path, control label or module name. Run <code>pwd</code> to check which copy of the SDK you’re using.</p>

      <h2 id="fix-startup">Missing entry</h2>
      <p>Compare the path in the error with the file you edited. The development runner needs the view file, including its extension.</p>
      <p><strong>In your project</strong>, look for <code>src/main.ts</code> and <code>vendor/foreign-views/</code>. Check that the <GuideLink id="api-cli-project--dev">dev script</GuideLink> points to <code>src/App.ts</code> for AppKit or <code>src/App.tsx</code> for React and Solid. Run <code>bun run dev</code> with no target. The <GuideLink id="quickstart">starter counter</GuideLink> should open at 0.</p>
      <p><strong>In the SDK checkout</strong>, look for <code>apps/</code> and <code>packages/</code>. The <GuideLink id="api-cli-checkout--dev">dev command</GuideLink> accepts a demo name such as <code>pulse</code> or an explicit path. This should open the Pulse sequencer.</p>
      <Snippet>{`bun run dev ./apps/pulse/src/App.tsx`}</Snippet>
      <p>If a saved change still has no effect, check <GuideLink id="refresh-restart">when to restart the development host</GuideLink>.</p>

      <h2 id="fix-create">Directory already exists at …</h2>
      <p>Check the destination before generating a project. If <code>MyCounter/</code> already contains the starter, <GuideLink id="new-project">continue setup</GuideLink> inside it. To create a separate project, choose an unused sibling name in the checkout.</p>
      <Snippet>{`bun run create-app ../MyCounter2 --react`}</Snippet>
      <p>Confirm that <code>../MyCounter2/src/main.ts</code> exists. In that new directory, run <code>bun install --ignore-scripts</code> and <GuideLink id="api-cli-project--check"><code>bun run check</code></GuideLink>. Expect one passing counter test.</p>

      <h2 id="fix-abi">Foreign Views ABI mismatch</h2>
      <p>The loaded Swift library and TypeScript encoder disagree about the protocol version. Stop the old process and check for a stale <code>FOREIGN_VIEWS_DEVELOPMENT_LIBRARY</code> override. Remove an outdated override and use the matching source tree.</p>
      <p>In the SDK checkout, verify the schema first. If it passes, the second command rebuilds the library and tests both JSX renderers offscreen.</p>
      <Snippet>{`bun tools/cli/schema.ts --check && bun run check inspector`}</Snippet>
      <p>If schema verification fails, reconcile the generated files with the <GuideLink id="extend">schema source</GuideLink> before rebuilding. For a generated project, <GuideLink id="fix-upgrade">check its vendored SDK</GuideLink> and restart its own <code>bun run dev</code>. Confirm that the window opens and handles a button press.</p>

      <h2 id="fix-render">Unsupported native view</h2>
      <p>Check the name after the diagnostic. Use a capitalized <GuideLink id="controls">native component</GuideLink> from the <GuideLink id="toolkit-imports">toolkit package for your framework</GuideLink>. In a <GuideLink id="solid">Solid</GuideLink> entry, put <code>/** @jsxImportSource @foreign-views/solid */</code> at the top and restart the dev runner. Confirm the control appears in the <GuideLink id="inspect-cli">Inspector tree</GuideLink>.</p>
      <dl>
        <dt>Text cannot have both children and a binding</dt>
        <dd>Two sources provide text. Keep either the child or <code>{`<Text bind={step} />`}</code>. Format the value with <code>step.map</code> if needed. Run the <GuideLink id="testing-bindings">binding test</GuideLink> and check that only one property changed.</dd>
        <dt>Slider outside its range</dt>
        <dd>Check the <GuideLink id="inputs">slider limits</GuideLink>. The minimum must be smaller than the maximum and the value must lie between them, including both ends. Defaults are 0 and 1. If the limits change, clamp the value in the same update. Test the minimum, maximum and first restored value.</dd>
      </dl>

      <h3 id="fix-imports">Module has no exported member</h3>
      <p>Check which package exports the missing name. In React, import <code>Button</code> from <code>@foreign-views/swiftui/react</code> and <code>Toolbar</code> from <code>@foreign-views/appkit/react</code>. In Solid, use the <code>/solid</code> suffix for both. Keep <code>runApp</code> and <code>nativeComponent</code> in the <GuideLink id="renderer-imports">renderer import</GuideLink>.</p>

      <h2 id="fix-list">List keys must be unique</h2>
      <p>Check the result of <code>keyOf</code> for duplicate values in the Solid list. Return a stable item ID. If IDs repeat across folders, include the folder ID too. Sort, filter and restore the list to check that <GuideLink id="row-state">row state</GuideLink> follows the item.</p>
      <p>For <strong>List needs a rowHeight of at least one point</strong>, inspect the first measurement. Pass a finite height of at least 1, including any row gap. If the measurement starts at zero, wait for layout before mounting the list. Scroll to the last row and check its position.</p>

      <h2 id="fix-input">Missing control</h2>
      <p><code>app.control</code> looks up a mounted control by its exact label. Inspect <code>app.nodes().map(n =&gt; n.props.label)</code>. In Pulse, look up <strong>Pause</strong> after pressing <strong>Play</strong>. Use <code>app.labels()</code> for the text readouts. Rerun the <GuideLink id="testing-clock">playhead test</GuideLink> and confirm that pausing leaves zero pending timers.</p>
      <dl>
        <dt>Control belongs to a different test root</dt>
        <dd>A handle came from another mount. Resolve it on the app receiving the event. To simulate a <GuideLink id="testing-bindings">stale press</GuideLink>, save the handle and call <code>app.render</code> on that same root before dispatch.</dd>
        <dt>Cannot advance a clock during a callback</dt>
        <dd>A timer tried to move its own clock. Schedule the next task with <code>after</code> or <code>every</code> and advance time from the test body. Assert <code>clock.pending</code> is zero after cleanup.</dd>
        <dt>Expected a positive hot state version</dt>
        <dd>Use a positive safe integer such as <code>1</code>. If a value resets silently instead, check for duplicate keys or a changed version. Keep the same renderer and version while trying a <GuideLink id="hot-state">development remount</GuideLink>.</dd>
      </dl>

      <h2 id="fix-modules">No foreign-views.json in …</h2>
      <p>Point the command at the app directory containing <GuideLink id="api-config-foreign-views">foreign-views.json</GuideLink>. It lists module directories relative to the app. Each directory contains a <GuideLink id="api-config-module">module.json</GuideLink>. In a generated project with modules, run <code>bun run modules --check</code> at the project root.</p>
      <p>Check a known module from the checkout. This command validates the existing files without rewriting them. Expect <code>apps/folio · FolioReader</code> in Terminal.</p>
      <Snippet>{`bun run modules --check apps/folio`}</Snippet>
      <dl>
        <dt>Stale generated bindings at …</dt>
        <dd>The declarations and generated files differ. Review the manifest edits and stop the development process. Run the regeneration command printed in the error, keeping <code>--swift</code> if present. In a generated project, use <code>bun run modules</code>. Rerun the check, review the diff and restart.</dd>
        <dt>Refusing to overwrite handwritten file</dt>
        <dd>The destination lacks the generator header. Preserve the file, move handwritten code to a separate module and update its imports. Generate again, then verify with <code>--check</code>. Adding a header to handwritten code allows a later run to overwrite it.</dd>
      </dl>

      <h2 id="fix-component">Missing or incompatible native component</h2>
      <p>Compare the component ID and version with the linked host. For an app module, <GuideLink id="module-build">regenerate and rebuild</GuideLink>. For a release-only <code>appkit.</code> failure, import the control explicitly or <GuideLink id="shipping-native">rebuild with all native controls</GuideLink>. Check that the same component mounts in the rebuilt app.</p>
      <p>For <strong>Open a window or embedded panel before calling</strong>, check whether the service has an active host. Start the call from a mounted view’s handler. In headless tests inject a fake service and <GuideLink id="testing-stale">check cancellation</GuideLink>. In the app, verify a reply before closing the window.</p>

      <h2 id="fix-inspector">No inspectors</h2>
      <p>Check how you launched the app. A standalone build has no inspection socket. In the SDK checkout, <GuideLink id="inspect-launch">start a development target</GuideLink> with <code>bun run dev pulse --inspect</code>. Keep the window open. From another terminal in the checkout run <code>bun run inspect list</code>. It should list a process ID.</p>
      <dl>
        <dt>Choose --pid PID</dt>
        <dd>Several apps are listening. Pick the process ID printed for your target. For example, if it is 1234, run <code>bun run inspect tree --pid 1234 --limit 5</code>. Refresh the ID after restarting.</dd>
        <dt>No measured view at this point</dt>
        <dd>Wait for layout. Measure from the top left of the content area in points. At Pulse’s initial size <code>bun run inspect hit 150 170</code> should find the first Coral pad. Scrolled-out rows may have no bounds.</dd>
        <dt>Expected a recent input batch</dt>
        <dd>Press a pad in Pulse, then run <code>bun run inspect explain</code> immediately. If you see <code>Input batch is unavailable</code>, repeat the action and request the latest batch. Look for the pad’s ID in the <GuideLink id="inspect-trace">update trace</GuideLink>.</dd>
      </dl>

      <h2 id="fix-snapshot">No snapshot for …</h2>
      <p>The temporary host exited early or timed out. Read the first compiler or startup error above this message. Confirm a Mac graphics session is available and try <GuideLink id="snapshots">a Pulse preview</GuideLink> from the checkout. A capture delay only starts after the first successful native update.</p>
      <p>For <strong>Choose a .png output</strong>, supply a lowercase <code>.png</code> extension. Try <code>bun run snapshot pulse .build/snapshots/test.png</code> and look for the saved path.</p>

      <h2 id="fix-build">Expected src/main.ts or main.ts in …</h2>
      <p><code>--project</code> takes the project root. It looks for <code>src/main.ts</code> first, then <code>main.ts</code>. A development view alone does not provide it. Use <code>bun run build pulse</code> for the checkout demo or <code>bun run build</code> in a generated project. <GuideLink id="shipping-build">Verify the signature</GuideLink> and look for <code>valid on disk</code>. See <GuideLink id="shipping-diagnostics">release diagnostics</GuideLink> for JavaScriptCore and signing failures.</p>

      <h2 id="fix-upgrade">A generated project still uses the old SDK</h2>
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
        <li>Run <GuideLink id="api-cli-project--check"><code>bun run check</code></GuideLink> and <code>bun run build</code> in that project. Compare a representative interaction in development and in the new bundle before retiring the previous build. The <GuideLink id="api-cli-checks">SDK verification suites</GuideLink> run separately in the checkout.</li>
      </ol>
    </article>
  );
}
