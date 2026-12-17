import { Disclosure } from "./Disclosure";
import { GuideLink } from "./GuideLink";
import { environment, summary } from "../../../benchmarks/desktop/results/m4-max.json";

const sizes = summary.toSorted((a, b) => a.appBytes.median - b.appBytes.median);
const times = summary.toSorted((a, b) => a.cleanMs.median - b.cleanMs.median);
const mib = (bytes: number) => (bytes / 2 ** 20).toFixed(2) + " MiB";
const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";

export function DesktopResults() {
  return <>
    <p>Compare seven builds of the same 64-pad <GuideLink id="pulse">Pulse</GuideLink> sequencer. Each includes the same {mib(environment.iconBytes)} icon.
      These are medians of {sizes[0].n} rounds on an {environment.chip} running macOS {environment.macOS}. JSC means system JavaScriptCore.
      The Bun builds include the runtime. Tauri uses system WebKit and Electron ships Chromium.</p>
    <div className="table-scroll release-table" tabIndex={0} role="region" aria-label="Signed Pulse bundle sizes">
      <table>
        <thead><tr><th>Implementation</th><th>Signed app</th><th>ZIP</th></tr></thead>
        <tbody>{sizes.map(row =>
          <tr key={row.variant}><td>{row.label}</td><td>{mib(row.appBytes.median)}</td><td>{mib(row.zipBytes.median)}</td></tr>)}</tbody>
      </table>
    </div>
    <Disclosure className="release-times" title="Compare clean builds and rebuilds after an edit">
      <p>Both columns include signing. Dependencies were downloaded first. The clean build starts without project outputs.
        The second changes a subtitle, reuses the build cache and produces another signed app. Neither time measures hot reload.</p>
      <div className="table-scroll release-table" tabIndex={0} role="region" aria-label="Pulse release build times">
        <table>
          <thead><tr><th>Implementation</th><th>Clean</th><th>After edit</th></tr></thead>
          <tbody>{times.map(row =>
            <tr key={row.variant}><td>{row.label}</td><td>{seconds(row.cleanMs.median)}</td><td>{seconds(row.rebuildMs.median)}</td></tr>)}</tbody>
        </table>
      </div>
      <p>Each pipeline does different work. Electron copies a prebuilt distribution. Tauri compiles its Rust dependencies.
        Foreign Views compiles a Swift host and reuses it on the next build. The direct SwiftUI build recompiles its sources each time.</p>
    </Disclosure>
  </>;
}
