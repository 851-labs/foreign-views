import type { ReactNode } from "react";
import { apps, type App, type AppKey } from "../apps-data";
import { AppFinder } from "../components/AppFinder";
import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

const repo = "https://github.com/851-labs/foreign-views/blob/main/";

function File({ path, children }: { path: string; children: ReactNode }) {
  return <a href={repo + path}>{children}</a>;
}

const walkthroughs: Record<AppKey, ReactNode> = {
  mail: <>
    <p>Open a message. Right-click another inbox with unread mail and choose <strong>Mark All as Read</strong>. Its badge clears while your message stays open. Press <kbd>⌘ Z</kbd> to undo.</p>
    <h3 id="mail-appkit">Swap the message list</h3>
    <p>Click <strong>Downloading Messages</strong>, select a message, then choose <strong>… → Use AppKit List</strong> in the middle column. The reader keeps its selection. Search for <code>miller</code> and press Return to move focus to the results. Try the arrow keys or right-click a row.</p>
    <Screenshot name="AppKit list" file="mail-appkit-window.jpg" width={1800} height={1129}
      alt="A message selected in the AppKit table next to Mail’s SwiftUI reader" />
    <p>To start in this mode, open a development window with the AppKit list enabled.</p>
    <Snippet>FOREIGN_VIEWS_MAIL_TABLE=1 bun run dev mail</Snippet>
    <p>Run <code>bun run check mail</code> to check the window offscreen. See the <File path="apps/mail/src/App.tsx">toolbar</File>, <File path="apps/mail/src/table.ts">table data source</File> and <File path="apps/mail/tests/table.test.tsx">selection tests</File>.</p>
  </>,
  logbook: <>
    <p>Search for <code>queue</code>, choose <strong>Errors</strong> and move between records with the arrow keys. Press <kbd>⌘ O</kbd> to open a local UTF-8 log or JSON Lines file.</p>
    <p>Press <kbd>⇧ ⌘ M</kbd> and choose <strong>Last</strong>. Compare the line number with the number of records read in the footer. Choose <strong>Back to logs</strong> to restore your search.</p>
    <Screenshot name="Logbook paging" file="logbook-paged-window.jpg" width={1800} height={1086}
      alt="The millionth record is selected in Logbook after reading only 320 records" />
    <p>Compare the <GuideLink id="native-table">native table</GuideLink> with the <File path="apps/logbook/src/pages.ts">paged data source</File>.</p>
  </>,
  pulse: <p>Turn off the first Coral pad. The count drops to 23. Mute Mint with its eye button to reach 15. Press <kbd>Space</kbd> to play and <strong>Reset</strong> to restore the opening pattern. Compare <GuideLink id="pulse-solid">Solid</GuideLink> or the <GuideLink id="desktop-releases">signed builds</GuideLink>.</p>,
  "pulse-solid": <p>Click <strong>Clear</strong>, light the last Iris pad and click <strong>Shift</strong>. The light wraps to the first column. Repeat these edits in <GuideLink id="pulse">React</GuideLink> and <GuideLink id="compare">compare updates</GuideLink>.</p>,
  swatchbook: <>
    <p>Drag a slider and switch renderers. The colors stay in place. Press <kbd>⌘ R</kbd> to reverse them, then <kbd>⇧ ⌘ C</kbd> to copy the SwiftUI gradient code.</p>
    <p>Compare the <File path="apps/swatchbook/src/panels/AppKit.ts">AppKit</File>, <File path="apps/swatchbook/src/panels/React.tsx">React</File> and <File path="apps/swatchbook/src/panels/Solid.tsx">Solid</File> panels in the <File path="apps/swatchbook/src/Swatchbook.swift">Swift host</File>. Learn how to <GuideLink id="embedded">embed a panel</GuideLink>.</p>
  </>,
  scope: <p>Choose another knot, change the ribbon width and press <kbd>Space</kbd> to pause. Drag to rotate the knot, then press <kbd>⌘ 0</kbd> to center it. Open the speedometer to see a <File path="apps/scope/src/native/PlaybackRate.swift">SwiftUI popover</File> with <GuideLink id="module-slots">named slots</GuideLink>.</p>,
  tidepool: <p>Drag across the <File path="apps/tidepool/src/native/TidePlot.swift">chart</File> and watch the readout change. Use the arrow keys to move in 15-minute steps. Switch harbors with <kbd>⌘ 2</kbd> to load another <GuideLink id="module-records">series of readings</GuideLink>.</p>,
  folio: <p>Press <kbd>⌘ F</kbd>, enter <code>current</code> and press Return to step through three matches. Bookmark a page with <kbd>⌘ D</kbd> and choose <strong>Show bookmarks</strong>. Run <code>bun run check folio</code> to exercise the <File path="apps/folio/src/native/Reader.swift">reader</File> and <GuideLink id="module-services">Swift service</GuideLink> offscreen.</p>,
  lumen: <p>Press <kbd>Space</kbd> to pause. Drag a point in the <File path="apps/lumen/src/curve.html">curve editor</File>, then drag the artwork. The <File path="apps/lumen/src/silk.metal">shader</File> responds while time stands still. Press <kbd>⇧ ⌘ S</kbd> to <GuideLink id="export">save the frame</GuideLink>.</p>,
  relay: <p>Choose <strong>10K</strong> in the <File path="apps/relay/src/Catalog.tsx">catalog</File>, search for <code>Orion-1250</code> and press Return. Star the result with <kbd>⌘ D</kbd> and clear the search. Try <GuideLink id="relay-load">Burst mode</GuideLink> to see how mounting every row changes the load.</p>,
  waveform: <p>Click the plus button to change three cycles to four. Toggle <strong>Harmonics</strong> and watch the <GuideLink id="local-html">SVG graph</GuideLink> redraw. For live edits, <code>bun run dev waveform</code> opens a development window.</p>,
  siri: <p>Press <kbd>⌘ N</kbd> and ask for directions. Start typing a second message, then switch conversations and come back. Your draft is still there. See the <File path="apps/siri/src/model.ts">sample replies</File> and how <GuideLink id="draft-react">keyed state</GuideLink> preserves drafts during development.</p>,
  inspector: <p>Select the Pulse process and search for <code>slider</code>. Select the row, then change the tempo in Pulse. Follow the control’s ID from the input event to the update. See <GuideLink id="inspect-trace">how to trace a change</GuideLink>.</p>,
};

function Launch({ app }: { app: App }) {
  if (app.key === "inspector") return <>
    <p>Open Pulse in development with inspection enabled. Keep its terminal running.</p>
    <Snippet>bun run dev pulse --inspect</Snippet>
    <p>In a second terminal at the repository root, open the Inspector window.</p>
    <Snippet>bun run start inspector</Snippet>
  </>;
  return <div className="app-launch">
    {app.runtimes.map(runtime => <div key={runtime}>
      <strong>Open with {runtime}</strong>
      <Snippet>{runtime === "Bun" || app.key === "swatchbook"
        ? "bun run start " + app.key
        : "bun run build " + app.key + " --jsc --open"}</Snippet>
    </div>)}
  </div>;
}

function Walkthrough({ app }: { app: App }) {
  return <>
    <h2 id={app.id}>{app.name}</h2>
    <div className="app-walkthrough" data-example={app.key}>
      <p className="app-meta">{app.language} · {app.renderers.join(" / ")} · {app.host} · {app.runtimes.join(" or ")}</p>
      <p>{app.description}</p>
      {app.key !== "pulse-solid" && <Screenshot name={app.name} {...app.image} />}
      <Launch app={app} />
      {walkthroughs[app.key]}
      <div className="app-links">
        <a href={repo + "apps/" + app.key + "/" + app.source}>{app.name} source</a>
        <a href={repo + "apps/" + app.test}>{app.name} tests</a>
        <GuideLink id="apps">Find another app</GuideLink>
      </div>
    </div>
  </>;
}

export default function Apps() {
  return <article id="apps">
    <h1>Example apps</h1>
    <p>Choose a macOS app to see its window, try an interaction and explore the source and tests.</p>
    <AppFinder />
    <p className="app-setup"><strong>All walkthroughs</strong>
      After <GuideLink id="setup">setup</GuideLink>, run a command from the repository root to build and open one window. Use <code>bun run start --list</code> to see all demo names in the terminal. If you see two <GuideLink id="jsc">runtimes</GuideLink>, choose one. Scope, Lumen and Relay require a Metal-capable Mac.</p>
    {apps.map(app => <Walkthrough key={app.key} app={app} />)}
  </article>;
}
