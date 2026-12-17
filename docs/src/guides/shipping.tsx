import { apps, toolchain } from "../../../benchmarks/bundle-size/baseline.json";
import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

const cases = ["TinyWindow", "Pulse React", "Lumen", "Scope", "Folio"] as const;
const size = (key: keyof typeof apps) => (apps[key].total / 2 ** 20).toFixed(2) + " MiB";

export default function Shipping() {
  return (
    <article id="shipping">
      <h1>Build a signed app</h1>
      <p>Package the same <GuideLink id="pulse">Pulse</GuideLink> sequencer twice. One app carries Bun. The other uses JavaScriptCore on the Mac. Both open native windows without a dev server or a separate Bun installation.</p>

      <h2 id="shipping-build">Build and verify Pulse</h2>
      <p>Start in <code>foreign-views/</code> after <GuideLink id="quickstart">setting up the checkout</GuideLink>. Both builds use Bun and the Swift toolchain. These commands write two bundles and check their signatures without opening a window.</p>
      <Snippet>{`bun run build pulse
bun run build pulse --jsc
codesign --verify --deep "Pulse React.app"
codesign --verify --deep ".build/jsc/Pulse React.app"`}</Snippet>
      <p>Successful verification is silent. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/release/release.ts">builder</a> signs each app ad hoc for local testing. Developer ID signing and notarization are separate distribution steps. A failed build leaves the previous bundle in place.</p>
      <p>From the same directory, open each build in turn. Toggle a pad, change the tempo, press <strong>Clear</strong>, then <strong>Reset</strong>. Quit before trying the next build. Both should restore the starting pattern.</p>
      <Snippet>{`open -W "Pulse React.app"
open -W ".build/jsc/Pulse React.app"`}</Snippet>
      <p>In a <GuideLink id="new-project">generated MyCounter project</GuideLink>, run <code>bun run build</code> and <code>bun run build --jsc</code> from <code>MyCounter/</code>. Look in <code>dist/MyCounter.app</code> and <code>dist/jsc/MyCounter.app</code>. See <GuideLink id="api-cli-project">project commands</GuideLink> for other build options.</p>

      <h2 id="shipping-runtime">Choose a runtime</h2>
      <dl>
        <dt>Bun</dt>
        <dd>Keep Bun for file access, network requests, subprocesses or Node dependencies. The executable runs the program and calls the Swift library through <code>bun:ffi</code>. Relay uses Bun to decompress its map data.</dd>
        <dt>System JavaScriptCore</dt>
        <dd>Use <code>--jsc</code> for local JavaScript, timers, promises and linked <GuideLink id="native-modules">Swift modules</GuideLink>. A Swift executable evaluates <code>Contents/Resources/Main.js</code> on a serial queue. Open the window synchronously in <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/src/main.ts">main.ts</a>. Start asynchronous work after mounting.</dd>
      </dl>
      <p>Both use the same native controls on the main thread. Only an explicit <GuideLink id="webview">WebView</GuideLink> gets a DOM. When Swift already owns the window, <GuideLink id="embedded">embed a panel</GuideLink> instead.</p>

      <h2 id="shipping-native">Check which controls ship</h2>
      <p>The builder reads Bun’s production bundle graph and omits unused groups of native controls before compiling Swift. A control reachable through a runtime toggle still ships. Mail keeps both message lists. Development and unrecognized bundle graphs keep the full host.</p>
      <p>If a dynamically constructed tag only fails in release, rebuild from the checkout with all built-ins. This replaces the JavaScriptCore Pulse bundle without opening it.</p>
      <Snippet>{`bun run build pulse --jsc --all-native`}</Snippet>
      <p>If that fixes the problem, use an explicit import or keep the flag. A custom module still needs <GuideLink id="module-build">registration</GuideLink>. Check the <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/release/native-features.ts">selection rules</a> and <a href="https://github.com/851-labs/foreign-views/blob/main/tools/tests/native-features.test.ts">release tests</a>.</p>

      <h2 id="shipping-size">Compare signed sizes</h2>
      <p>These <a href="https://github.com/851-labs/foreign-views/blob/main/benchmarks/bundle-size/baseline.json">checked-in baselines</a> sum the lengths of regular files inside each signed app, including its icon and resources. Measurements used {toolchain.arch}, Bun {toolchain.bun}, Swift {toolchain.swift} and macOS SDK {toolchain.macOSSDK}.</p>
      <div className="table-scroll release-table" tabIndex={0} role="region" aria-label="Signed application size by runtime">
        <table>
          <thead><tr><th>App</th><th>Bun</th><th>JavaScriptCore</th></tr></thead>
          <tbody>{cases.map(name => <tr key={name}><td>{name}</td><td>{size(`bun/${name}`)}</td><td>{size(`jsc/${name}`)}</td></tr>)}</tbody>
        </table>
      </div>
      <p>In <code>foreign-views/</code>, the first command builds both TinyWindow variants. The second rebuilds the full comparison set. Both stay offscreen and report total, native and program bytes separately.</p>
      <Snippet>{`bun run check size
bun run check size --all`}</Snippet>
      <p>Each total may grow by 96 KiB, native code by 64 KiB and program bytes by 96 KiB for Bun or 16 KiB for JavaScriptCore. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/release/bundle-size.ts">check</a> evaluates each limit independently. For launch times and memory, see <GuideLink id="performance">performance</GuideLink>.</p>

      <h2 id="shipping-diagnostics">Diagnose release failures</h2>
      <dl>
        <dt><code>JavaScriptCore does not provide …</code></dt>
        <dd>Check dependencies for Bun or Node imports and globals such as <code>fetch</code>. Move that operation to a Swift service or build with Bun. Exercise deferred callbacks too. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/embed.ts">bundler</a> catches only some missing globals.</dd>
        <dt><code>Call runApp or open a window synchronously at the entry point.</code></dt>
        <dd>Move the initial render ahead of any <code>await</code>. Mount a loading state first.</dd>
        <dt><code>resource fork, Finder information, or similar detritus not allowed</code></dt>
        <dd>A synced folder can attach Finder metadata after signing. For a strict check, run <code>bun run check bundles</code> from the checkout. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/release/bundles.ts">verifier</a> tests clean copies of the default builds in a temporary folder, verifies each signature with <code>--strict --deep</code> and launches the copies offscreen.</dd>
        <dt>A control works in development but fails in the bundle</dt>
        <dd>From the checkout run <code>bun run check controls</code> to exercise real control updates offscreen, then <code>bun run check jsc</code> to rebuild and test the compatible demos in isolation. Release apps omit the development Inspector and file watcher. See <GuideLink id="troubleshooting">troubleshooting</GuideLink> for other failures.</dd>
      </dl>
    </article>
  );
}
