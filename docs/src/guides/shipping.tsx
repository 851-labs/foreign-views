import { apps, toolchain } from "../../../benchmarks/bundle-size/baseline.json";
import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

const cases = ["TinyWindow", "Pulse React", "Lumen", "Scope", "Folio"] as const;
const size = (key: keyof typeof apps) => (apps[key].total / 2 ** 20).toFixed(2) + " MiB";

export default function Shipping() {
  return (
    <article id="shipping">
      <h1>Build a signed app</h1>
      <p>Turn <GuideLink id="quickstart">your first app</GuideLink> into a standalone Mac app at <code>dist/MyCounter.app</code>. It runs without a development server or a separate Bun installation.</p>

      <h2 id="shipping-build">Build and verify the signature</h2>
      <p><strong>In your project</strong>, run these commands from <code>MyCounter/</code>. If you chose another directory name, replace <code>MyCounter</code> in the bundle path.</p>
      <Snippet>{`bun run build &&
  codesign --verify --deep --verbose=2 dist/MyCounter.app`}</Snippet>
      <p>Look for <code>valid on disk</code>. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/release/release.ts">builder</a> signs the app ad hoc for local testing. For distribution outside the Mac App Store, plan for Developer ID signing and notarization separately. A failed build leaves the previous bundle in place, so verify only after the build succeeds.</p>
      <p>To try the result, run <code>open dist/MyCounter.app</code> and press the counter button twice. The count should reach 2. See <GuideLink id="api-cli-project--build">Generated project commands</GuideLink> for the build flags.</p>

      <h2 id="shipping-runtime">Choose a runtime</h2>
      <dl>
        <dt>Bun</dt>
        <dd>Keep the default build for file access, network requests, subprocesses or Node dependencies. The executable runs the program and calls the Swift library through <code>bun:ffi</code>. <GuideLink id="relay">Relay</GuideLink> uses Bun to decompress its map data.</dd>
        <dt>System JavaScriptCore</dt>
        <dd>Use <code>--jsc</code> for local JavaScript, timers, promises and linked <GuideLink id="native-modules">Swift modules</GuideLink>. A Swift executable evaluates <code>Contents/Resources/Main.js</code> on a serial queue. Open the window synchronously in <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/src/main.ts">main.ts</a>. Start asynchronous work after mounting.</dd>
      </dl>
      <p>In <code>MyCounter/</code>, build a second copy with JavaScriptCore. The two bundles can coexist.</p>
      <Snippet>{`bun run build --jsc &&
  codesign --verify --deep --verbose=2 dist/jsc/MyCounter.app`}</Snippet>
      <p>Both use the same native controls on the main thread. Only an explicit <GuideLink id="webview">WebView</GuideLink> gets a DOM. When Swift already owns the window, <GuideLink id="embedded">embed a panel</GuideLink> instead.</p>

      <h2 id="shipping-checkout">Package a demo from the SDK checkout</h2>
      <p><strong>In the SDK checkout</strong>, run these commands from <code>foreign-views/</code> to build <GuideLink id="pulse">Pulse</GuideLink> for both runtimes. These commands leave the apps closed.</p>
      <Snippet>{`bun run build pulse &&
  codesign --verify --deep --verbose=2 "Pulse React.app"
bun run build pulse --jsc &&
  codesign --verify --deep --verbose=2 ".build/jsc/Pulse React.app"`}</Snippet>
      <p>To compare them, open each app in turn. Toggle a pad, change the tempo, press <strong>Clear</strong>, then <strong>Reset</strong>. Both should restore the starting pattern. Quit the first app to open the second.</p>
      <Snippet>{`open -W "Pulse React.app"
open -W ".build/jsc/Pulse React.app"`}</Snippet>
      <p>Use <code>bun run build --all</code> for all 13 <GuideLink id="apps">examples</GuideLink> with their default runtimes. <GuideLink id="swatchbook">Swatchbook</GuideLink> embeds JavaScriptCore in a Swift app. The others include Bun. For an external app with <code>src/main.ts</code>, pass its directory to <GuideLink id="api-cli-checkout--build"><code>bun run build --project</code></GuideLink>. Add <code>--solid</code> for Solid.</p>

      <h2 id="shipping-native">Check which controls ship</h2>
      <p>The builder reads Bun’s production bundle graph and omits unused groups of native controls before compiling Swift. A control reachable through a runtime toggle still ships. <GuideLink id="mail">Mail</GuideLink> keeps both message lists. Development and unrecognized bundle graphs keep the full host.</p>
      <p>If a dynamic tag fails only in release, rebuild the same runtime with all built-in controls.</p>
      <p><strong>In your project</strong>, run this from <code>MyCounter/</code> for the Bun build at <code>dist/MyCounter.app</code>.</p>
      <Snippet>{`bun run build --all-native`}</Snippet>
      <p>For the JavaScriptCore build at <code>dist/jsc/MyCounter.app</code>, use this command in the same directory.</p>
      <Snippet>{`bun run build --jsc --all-native`}</Snippet>
      <p>Quit the old app, open the rebuilt copy and repeat the action. If the control now works, use an explicit import or keep the flag. A custom module still needs <GuideLink id="module-build">registration</GuideLink>.</p>
      <p><strong>In the SDK checkout</strong>, the equivalent command for the <GuideLink id="shipping-checkout">Pulse demo</GuideLink> replaces <code>.build/jsc/Pulse React.app</code> without launching it.</p>
      <Snippet>{`bun run build pulse --jsc --all-native`}</Snippet>
      <p>See the <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/release/native-features.ts">selection rules</a> and <a href="https://github.com/851-labs/foreign-views/blob/main/tools/tests/native-features.test.ts">release tests</a>.</p>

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
        <dd>A synced folder can attach Finder metadata after signing. In your project, try a fresh build outside the synced folder and <GuideLink id="shipping-build">verify the new signature</GuideLink>. In the SDK checkout, <code>bun run check bundles</code> tests clean copies of the default demos in a temporary folder. The <a href="https://github.com/851-labs/foreign-views/blob/main/tools/check/release/bundles.ts">verifier</a> checks each signature with <code>--strict --deep</code> and launches the copies offscreen.</dd>
        <dt>A control works in development but fails in the bundle</dt>
        <dd>First <GuideLink id="shipping-native">rebuild your project with all native controls</GuideLink>. To check the SDK separately, run <code>bun run check controls</code> in the checkout to exercise control updates offscreen, then <code>bun run check jsc</code> to rebuild and test the compatible demos. Release apps omit the development Inspector and file watcher. See <GuideLink id="troubleshooting">troubleshooting</GuideLink> for other failures.</dd>
      </dl>
    </article>
  );
}
