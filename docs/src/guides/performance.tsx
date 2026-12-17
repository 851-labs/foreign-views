import { DesktopResults } from "../components/DesktopResults";
import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Performance() {
  return (
    <article id="performance">
      <h1>Performance</h1>
      <p>Compare React and Solid on the same Pulse edit. Then measure how much data reaches Swift and when the change appears on screen.</p>
      <h2 id="renderer-cost">Replay the same edit in React and Solid</h2>
      <p><strong>In the <GuideLink id="setup">SDK checkout</GuideLink></strong>, run the comparison without opening a window. It checks that <GuideLink id="pulse">Pulse</GuideLink> and <GuideLink id="pulse-solid">Pulse Solid</GuideLink> produce the same tree after identical inputs.</p>
      <Snippet>{`bun run bench compare`}</Snippet>
      <p>Open <code>.build/bench/comparison.json</code> and compare a tempo change with shifting the full pattern. Read the time and bytes per action. Timings cover production JavaScript through packet encoding. They exclude FFI, SwiftUI and <GuideLink id="live-metrics">display latency</GuideLink>.</p>
      <p>Each timing is the median of five runs on an Apple M4 Max with Bun 1.4.5. Each run used 64 warmups and 256 samples per renderer and action. The byte counts are means per action. Both versions sent the same amount of data.</p>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Action</th><th>React</th><th>Solid</th><th>Mean bytes</th></tr></thead>
          <tbody>
            <tr><td>Mount</td><td>0.1087 ms</td><td>0.3102 ms</td><td>14,001</td></tr>
            <tr><td>Toggle pad</td><td>0.0440 ms</td><td>0.0213 ms</td><td>76</td></tr>
            <tr><td>Mute / unmute</td><td>0.0381 ms</td><td>0.0212 ms</td><td>162</td></tr>
            <tr><td>Tempo</td><td>0.0314 ms</td><td>0.0022 ms</td><td>22</td></tr>
            <tr><td>Move cursor</td><td>0.0390 ms</td><td>0.0212 ms</td><td>143</td></tr>
            <tr><td>Shift pattern</td><td>0.0547 ms</td><td>0.1676 ms</td><td>1,223.375</td></tr>
          </tbody>
        </table>
      </div>
      <p>In this run, Solid checked 4 host nodes on a pad toggle and React checked 108. React spent less time on a full-pattern shift. Both versions mounted 234 nodes. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/comparison.md">how the two implementations differ</a>.</p>
      <h2 id="metrics">Inspect the cost of a commit</h2>
      <p>To see the work behind one interaction, open <GuideLink id="relay">Relay</GuideLink> with tracing enabled. Change the sort order and watch the terminal.</p>
      <Snippet>{`FOREIGN_VIEWS_TRACE=1 bun run dev relay`}</Snippet>
      <p>Each commit that sends a packet logs command, property, byte and node counts plus encoding and native call times. Import <code>bridgeStats</code> from <code>@foreign-views/core</code> to get cumulative <code>commits</code>, <code>bytes</code>, <code>commands</code>, <code>encodeMs</code> and <code>nativeMs</code>, along with the current <code>nodes</code> count. To follow an input through its commits, <GuideLink id="inspect-trace">trace a pad press</GuideLink>. Turn tracing and inspection off before timing a run.</p>
      <h2 id="relay-load">Compare windowed and fully mounted lists</h2>
      <p>Close the development app and open the standalone Relay demo.</p>
      <Snippet>{`bun run start relay`}</Snippet>
      <p>Set the fleet to <strong>10K</strong> with the search cleared and playback running. Sort the catalog by altitude. Turn on <strong>Burst</strong> and sort again. Watch the node count in the header.</p>
      <p>In the default windowed list, only a slice of the rows mounts. A <GuideLink id="text-bindings">text binding</GuideLink> connects each mounted radio reading to its data source. Windowed mode samples these rows every 500 ms during playback. Burst mounts the full catalog and samples up to 512 rows every 125 ms. The initial mount and a full sort can briefly delay input. Both modes send all 10,000 points to Metal.</p>
      <h2 id="benchmark">Measure the cost of sorting 10,000 rows</h2>
      <p>Run the headless suite in the SDK checkout. See <GuideLink id="api-cli-benchmarks">Benchmark commands</GuideLink> for individual workloads and display requirements.</p>
      <Snippet>{`bun run bench`}</Snippet>
      <p>The headless benchmark writes <code>.build/bench/results.json</code>. One local run on an Apple M4 Max with macOS 27.2.1 and Bun 1.4.5 measured these costs for sorting 10,000 rows in Relay.</p>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Mode</th><th>Nodes</th><th>Sent bytes</th><th>React + encode</th></tr></thead>
          <tbody>
            <tr><td>Windowed</td><td>509</td><td>18,626</td><td>2.2 ms</td></tr>
            <tr><td>Burst</td><td>60,125</td><td>40,044</td><td>198.9 ms</td></tr>
          </tbody>
        </table>
      </div>
      <p>These single samples measure React work and packet creation. They exclude SwiftUI layout, compositing, and display latency. Results vary with hardware and load.</p>
      <h2 id="desktop-releases">Compare signed Mac apps</h2>
      <DesktopResults />
      <p>Run these offscreen checks from the SDK checkout. Use <code>bun run bench --list</code> to see all benchmarks and which ones require a dedicated display.</p>
      <ul>
        <li><code>bun run check size</code> checks two signed label apps against size budgets. Run <code>bun run check size --all</code> locally to test native feature selection and check all 24 signed bundles.</li>
        <li><code>bun run bench size</code> adds handwritten Swift baselines for the label and Mail. The Swift Mail example has a smaller dataset and one list implementation.</li>
        <li><code>bun run bench desktop</code> runs the full Pulse comparison on Apple silicon. Prepare <a href="https://github.com/851-labs/foreign-views/tree/main/benchmarks/desktop">Rust and the pinned Electron distribution</a> first.</li>
      </ul>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/desktop-benchmarks.md">Build times, ranges and methods</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/benchmarks/desktop/results/m4-max.json">Raw measurements</a></p>
      <h2 id="live-metrics">Measure a live Mac window</h2>
      <p>Use a dedicated display session. These tests bring many windows to the front. Leave the machine free of other builds.</p>
      <Snippet>{`FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench launch --jsc --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --jsc --smoke
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench pulse --frames --jsc --smoke`}</Snippet>
      <p>The first command builds ten variants of the same label. Compare plain AppKit and SwiftUI with the equivalent TypeScript views, then switch between Bun and JavaScriptCore. The runner measures app launch, the first plausible text, a stable glyph match and memory usage. Capture setup is included in the pixel timings.</p>
      <p>Pulse compares a handwritten SwiftUI screen with React and Solid on both runtimes. One pass measures main-thread CPU during pad edits. The other samples just the benchmark window to check when a changed pad or cursor first appears. A model write and a visible change are separate events.</p>
      <p>On an Apple M4 Max, the JavaScriptCore label apps took 3.81–3.94 MiB each. Their Bun counterparts took 88.14–88.26 MiB. Both sizes include the measurement library. We also drove 5,050 Pulse edits per pass. Later pad edits typically showed motion after 33–34 ms in TypeScript and 16 ms in handwritten SwiftUI. The capture pass showed all 1,200 playback steps. Differences in median motion between the two TypeScript runtimes were smaller than one 120 Hz sample interval.</p>
      <p>The short runs check behavior. Omit <code>--smoke</code> for repeated trials and distributions under <code>.build/bench/</code>.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/window-benchmarks.md">Window results and timing boundaries</a></p>
      <h2 id="native-metrics">Measure a single row edit and cell reuse</h2>
      <Snippet>{`bun run bench edits
bun run bench recycling`}</Snippet>
      <p>Measure a one-row change in a table of up to 100,000 records. In the recorded run the largest edit was 291 bytes, compared with about 7 MB for the full dataset. The second benchmark replays the same Mail inbox with and without AppKit cell reuse. It checks visible rows, selection, keyboard input and accessible labels. Display submission time is separate from physical screen presentation.</p>
      <p>See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/recycling.md">recycling experiment</a> and the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/static-jsx.md">static JSX experiment</a> for the adoption decisions.</p>
      <h2 id="mail-metrics">Time a selection highlight in Mail</h2>
      <p>Use a dedicated display session. Both commands activate a <GuideLink id="mail">Mail</GuideLink> test window.</p>
      <Snippet>{`FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail
FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail --frames`}</Snippet>
      <p>Both commands run Mail’s AppKit table with two different parents. The first measures submission and checks already mounted cells. The second samples only the fixture window to identify the frame containing the requested highlight. It does not save a recording.</p>
      <p>In six pairs on a 120 Hz display, the AppKit and SwiftUI parents reached the expected highlight in 7.59 ms and 7.46 ms at the median after the first key. The difference is smaller than a refresh interval. All 720 selections appeared. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/mail-performance.md">the measurements and limits</a>.</p>
      <h2 id="patch-size">Compare patch and full tree sizes</h2>
      <p>In a separate benchmark, changing one four-byte label in a 10,000-row tree sent 23 bytes. The former whole-tree JSON path sent 3,269,512 bytes. Both incremental delivery and binary encoding contributed to the difference. The first mount still sends the entire tree.</p>
      <p>Read the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/performance.md">full measurements and methodology</a> or the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/benchmark-plan.md">plan for comparing Foreign Views with handwritten SwiftUI</a>.</p>
    </article>
  );
}
