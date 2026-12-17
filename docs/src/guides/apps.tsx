import { Fragment, useContext, type ReactNode } from "react";
import { appFor, apps, type App, type StepId } from "../apps-data";
import { AppFinder } from "../components/AppFinder";
import { ActiveHash, GuideLink } from "../components/GuideLink";
import { Reading } from "../components/ReadingSession";
import { Screenshot } from "../components/Screenshot";
import { Snippet, SnippetTabs } from "../components/Snippet";
import { useHydrated } from "../components/useHydrated";
import { codeLink } from "../site";

function File({ path, children }: { path: string; children: ReactNode }) {
  return <a href={codeLink("apps/" + path)}>{children}</a>;
}

const steps: Record<StepId, ReactNode> = {
  "mail-message": <>
    <p>In Favorites, expand <strong>All Archive</strong> and choose <strong>Personal</strong>. Press <kbd>⌘ F</kbd>, search for <code>nina</code> and open Nina Park’s first <strong>A new reading list</strong> message.</p>
    <p>Expand <strong>All Inboxes</strong>. Right-click <strong>Work</strong> and choose <strong>Mark All as Read</strong>. The Work badge disappears. Nina’s message stays open and the search still says <code>nina</code>.</p>
  </>,
  "mail-action": <>
    <p>Click <strong>Undo</strong> below the message or press <kbd>⌘ Z</kbd> to restore the badge. Each <GuideLink id="api-components-sidebar-item">SidebarItem</GuideLink> gives its own folder and account to its menu. See how to <GuideLink id="mail-target">target the clicked mailbox</GuideLink> while keeping Personal selected.</p>
  </>,
  "mail-appkit": <>
    <p>Clear the search, select <strong>All Inboxes</strong> and click <strong>Downloading Messages</strong>. Open a message, then choose <strong>… → Use AppKit List</strong> in the middle column. The reader keeps its selection. Search for <code>miller</code> and press Return to move focus to the results. Try the arrow keys or right-click a row.</p>
    <Screenshot name="AppKit list" file="mail-appkit-window.jpg" width={1800} height={1129}
      alt="A message selected in the AppKit table next to Mail’s SwiftUI reader" />
    <p>To start in this mode, open a development window with the AppKit list enabled.</p>
    <Snippet>FOREIGN_VIEWS_MAIL_TABLE=1 bun run dev mail</Snippet>
    <p>Run <code>bun run check mail</code> to check the window offscreen. Follow the <GuideLink id="api-components-toolbar">Toolbar</GuideLink> from <File path="mail/src/App.tsx">App.tsx</File> to the <File path="mail/src/table.ts">table data source</File> and <File path="mail/tests/table.test.tsx">selection tests</File>.</p>
  </>,
  "logbook-find": <>
    <p>Press <kbd>⌘ F</kbd>, enter <code>thumbnail</code> and choose <strong>Errors</strong>. Move between matching records with the arrow keys. To use your own UTF-8 log or JSON Lines file, press <kbd>⌘ O</kbd>.</p>
  </>,
  "logbook-pages": <>
    <p>Press <kbd>⇧ ⌘ M</kbd> and choose <strong>Last</strong>. Compare line 1,000,000 with the number of records read in the footer. Choose <strong>Back to logs</strong> to restore your search and selection.</p>
    <Screenshot name="Logbook paging" file="logbook-paged-window.jpg" width={1800} height={1086}
      alt="The millionth record is selected in Logbook after reading only 320 records" />
    <p>Compare the <GuideLink id="native-table">native table</GuideLink> with <GuideLink id="api-appkit-paged-table-view">PagedTableView</GuideLink> and its <File path="logbook/src/pages.ts">page requests</File>.</p>
  </>,
  "folio-bookmark": <>
    <p>Press <kbd>⌘ F</kbd> and search for <code>current</code>. Three pages match. Press Return to visit the highlights, then press <kbd>⌘ D</kbd> to bookmark a page. Click the bookmark beside the sidebar heading to show just that page.</p>
  </>,
  "folio-search": <>
    <p>The <GuideLink id="api-appkit-ns-search-field">NSSearchField</GuideLink> sends the query to a <GuideLink id="module-services">Swift service</GuideLink>. A <File path="folio/src/native/Index.swift">Swift actor</File> counts matches by page. Run <code>bun run check folio</code> to exercise the <File path="folio/src/native/Reader.swift">reader</File> and service offscreen.</p>
  </>,
  "siri-find": <>
    <p>Press <kbd>⌘ F</kbd> and type <code>picnic blanket</code>. Open <strong>Directions to Meadow Dr</strong> and click <strong>Maps</strong> to reveal the route to Mothers Meadow. The search matched text inside a reply.</p>
  </>,
  "siri-drafts": <>
    <p>Press <kbd>⌘ N</kbd> and ask for directions. Type a draft in the <GuideLink id="api-components-text-field">TextField</GuideLink>, switch conversations, then come back. Your draft is still there. See the <File path="siri/src/model.ts">sample replies</File> and how <GuideLink id="draft-react">keyed state</GuideLink> preserves drafts during development.</p>
  </>,
  "pulse-rhythm": <>
    <p>Click the <strong>Coral</strong> pad under <strong>01</strong>. The count drops from 24 to 23. Mute <strong>Mint</strong> with its eye button to reach 15. Press <kbd>Space</kbd> to play, drag the tempo <GuideLink id="api-components-slider">Slider</GuideLink> and press <kbd>Space</kbd> again to pause. Click <strong>Reset</strong> to restore the opening pattern.</p>
  </>,
  "compare": <>
    <p>For live edits, run <code>bun run dev pulse</code> and <code>bun run dev pulse-solid</code> in separate terminals. Click the first Coral pad in each window. Both counts fall to 23. The <GuideLink id="react">React</GuideLink> version replaces one row. <GuideLink id="pulse-solid">Pulse Solid</GuideLink> updates one cell in its store.</p>
    <p>Run the <GuideLink id="testing">headless tests</GuideLink> in the SDK checkout. A controlled clock lets the tests compare both view trees, update sizes and playback timing.</p>
    <Snippet>bun test ./apps/pulse/tests</Snippet>
    <p>Compare the <GuideLink id="renderer-cost">renderer benchmark</GuideLink> and <GuideLink id="desktop-releases">signed builds</GuideLink>, or <GuideLink id="inspect-demo">trace a tempo change</GuideLink> in Inspector.</p>
  </>,
  "pulse-solid-shift": <>
    <p>Set <strong>Tempo</strong> to 144 BPM and click <strong>Shift</strong>. The Iris pad at step 16 wraps to 01. Turn on <strong>Coral 04</strong>, <strong>Gold 03</strong>, <strong>Mint 09</strong> and <strong>Iris 12</strong> to raise the count from 24 to 28.</p>
  </>,
  "pulse-solid-trace": <>
    <p>Click <strong>12</strong> above the grid to move the outline. In <GuideLink id="solid">Solid</GuideLink>, <code>createSelector</code> marks the current step and <GuideLink id="api-packages-solid--createHotSignal">createHotSignal</GuideLink> stores the tempo. Try the same edits in <GuideLink id="pulse">Pulse</GuideLink> and <GuideLink id="compare">compare updates</GuideLink>.</p>
  </>,
  "inspect-demo-event": <>
    <p>Choose <GuideLink id="pulse">Pulse</GuideLink> and select <strong>Tempo</strong>. Look for 124 under <strong>Properties</strong>. Match the slider’s ID under <strong>Input events</strong> to the updates under <strong>Recent changes</strong>. Both the slider and its text change.</p>
  </>,
  "inspect-demo-trace": <>
    <p>Change the tempo again. See how <File path="inspector/src/Activity.tsx">Activity.tsx</File> pairs each event with the resulting updates, <GuideLink id="inspect-trace">trace a change</GuideLink> in the terminal or use the <GuideLink id="api-packages-core-inspect-client">inspection client</GuideLink> from TypeScript.</p>
  </>,
  "lumen-ribbons": <>
    <p>Press <kbd>Space</kbd> to pause <strong>Silk drift</strong>. Drag the middle point of <strong>Flow curve</strong> upward to widen the ribbons near the center. Drag the artwork to reposition it. Choose <strong>Lagoon</strong> and press <kbd>⇧ ⌘ S</kbd> to <GuideLink id="export">save the frame</GuideLink> as a PNG.</p>
  </>,
  "lumen-curve": <>
    <p>The <File path="lumen/src/curve.html">curve editor</File> sends point changes to React through a <GuideLink id="api-components-web-view">WebView</GuideLink>. See how <GuideLink id="webview">web content</GuideLink> talks to the host and how the <File path="lumen/src/silk.metal">shader</File> uses those same five points.</p>
  </>,
  "scope-crossing": <>
    <p>Select <strong>Cinquefoil</strong>. The toolbar shows a winding ratio of 2 to 5. Press <kbd>Space</kbd> to pause, drag the knot to rotate it and increase <strong>Ribbon width</strong> to spread the strands apart. Press <kbd>⌘ 0</kbd> to center the knot.</p>
  </>,
  "scope-controls": <>
    <p>Follow the preset and ribbon width into <GuideLink id="api-components-metal-view">MetalView</GuideLink>. The <File path="scope/src/knot.metal">shader</File> calculates the position and color of each strand. Open the speedometer to see a <File path="scope/src/native/PlaybackRate.swift">SwiftUI popover</File> with <GuideLink id="module-slots">named slots</GuideLink>. See <GuideLink id="metalview">Metal graphics</GuideLink> for a smaller example.</p>
  </>,
  "relay-find": <>
    <p>Choose <strong>10K</strong> in the <File path="relay/src/Catalog.tsx">catalog</File>, press <kbd>⌘ F</kbd>, enter <code>Orion-1250</code> and press Return. Drag the globe, then click the crosshair to center the satellite. Switch from <strong>Signal</strong> to <strong>Power</strong> and move the pointer across the chart to read earlier values.</p>
  </>,
  "relay-selection": <>
    <p>Press <kbd>⌘ D</kbd> to star the result and clear the search. React passes the same selection to the <GuideLink id="api-components-metal-view">MetalView</GuideLink> and the <File path="relay/src/chart.html">WebKit chart</File>. Try <GuideLink id="relay-load">Burst mode</GuideLink> to see how mounting every row changes the load.</p>
  </>,
  "waveform-smooth": <>
    <p>Turn off <strong>Harmonics</strong> to remove the small ripples. Click <strong>+</strong> once to fit four cycles into the same space. Reduce the count to one with <strong>−</strong>, then turn Harmonics back on.</p>
  </>,
  "waveform-redraw": <>
    <p>React uses the cycle count and <GuideLink id="api-components-toggle">Toggle</GuideLink> value to generate 15 curves. WebKit displays the <GuideLink id="local-html">local SVG graph</GuideLink> with page scripts disabled. For live edits, <code>bun run dev waveform</code> opens a development window.</p>
  </>,
  "swatchbook-switch": <>
    <p>With <strong>Afterglow</strong> selected, click <strong>Rotate 30°</strong> under Start. Its hue changes from 322° to 352° and End stays at 28°. Switch to React or Solid. Both colors carry over. Press <kbd>⌘ R</kbd> to reverse them, then <kbd>⇧ ⌘ C</kbd> to copy the SwiftUI gradient code.</p>
  </>,
  "swatchbook-bindings": <>
    <p>Each <GuideLink id="api-swift-foreign-views-embedded-foreign-view">ForeignView</GuideLink> connects to a separate Swift binding. Compare the <File path="swatchbook/src/panels/AppKit.ts">AppKit</File>, <File path="swatchbook/src/panels/React.tsx">React</File> and <File path="swatchbook/src/panels/Solid.tsx">Solid</File> panels inside the <File path="swatchbook/src/Swatchbook.swift">Swift host</File>. Learn how to <GuideLink id="embedded-jsx">embed a JSX panel in SwiftUI</GuideLink>.</p>
  </>,
  "tidepool-harbors": <>
    <p>Drag across the chart to snap the orange marker to a quarter hour. At Cypress Cove, click the first <strong>Low tide</strong> card and choose <strong>ft</strong>. Press <kbd>⌘ 2</kbd> to visit Driftwood Bay. The chart changes and keeps your time and units.</p>
  </>,
  "tidepool-cursor": <>
    <p>Use the arrow keys to move the marker in 15-minute steps. The <File path="tidepool/src/native/TidePlot.swift">chart</File> receives <GuideLink id="module-records">97 readings</GuideLink> from <File path="tidepool/src/model.ts">model.ts</File>. A native <GuideLink id="api-appkit-ns-segmented-control">NSSegmentedControl</GuideLink> switches units.</p>
  </>,
};

function Launch({ app }: { app: App }) {
  const focused = appFor(useContext(ActiveHash)) === app;
  const session = useContext(Reading);
  if (app.key === "inspector") return <>
    <p>In the <GuideLink id="setup">SDK checkout</GuideLink>, open Pulse with inspection and labels enabled. Leave this terminal running.</p>
    <Snippet>FOREIGN_VIEWS_INSPECT_LABELS=1 bun run dev pulse --inspect-sources</Snippet>
    <p>Set Tempo to 124 in Pulse. Open Inspector from the same directory in a second terminal.</p>
    <Snippet>bun run start inspector</Snippet>
  </>;
  const commands = app.runtimes.map(label => ({
    label, file: label, language: "sh" as const,
    code: label === "Bun" || app.key === "swatchbook"
      ? "bun run start " + app.key
      : "bun run build " + app.key + " --jsc --open",
  }));
  return <>
    <p>From the <GuideLink id="setup">SDK checkout</GuideLink>, build and open {app.name}{app.runtimes.length > 1 && <> with either <GuideLink id="shipping-runtime">runtime</GuideLink></>}.{app.capabilities.includes("Metal") && " You’ll need a Mac with Metal support."}</p>
    {focused && commands.length > 1
      ? <SnippetTabs label={app.name + " runtime"} prefix={"run-" + app.id}
          tabs={commands} active={session?.runtime ?? 0} onSelect={index => session?.setRuntime(index)} />
      : commands.map(({ file, code }) => <Snippet key={file} language="sh" file={file}>{code}</Snippet>)}
  </>;
}

function Walkthrough({ app, hidden }: { app: App; hidden?: boolean }) {
  const Heading = appFor(useContext(ActiveHash)) ? "h2" : "h3";
  return <div className="app-walkthrough" data-example={app.key} hidden={hidden}>
    <p>{app.description}</p>
    <p className="app-meta">{app.language} · {app.renderers.join(" / ")} · {app.host} · {app.runtimes.join(" or ")}</p>
    <Launch app={app} />
    <Screenshot name={app.name} {...app.image} />
    {app.headings.map(({ id, title }) => <Fragment key={id}>
      <Heading id={id}>{title}</Heading>
      {steps[id]}
    </Fragment>)}
    <div className="app-links">
      <File path={app.key + "/" + app.source}>{app.name} source</File>
      <File path={app.test}>{app.name} tests</File>
    </div>
  </div>;
}

export default function Apps() {
  const selected = appFor(useContext(ActiveHash));
  const ready = useHydrated();
  return <article id="apps" data-current-app={selected?.id}>
    <h1 id={selected?.id}>{selected?.name ?? "Examples"}</h1>
    {!selected && <p>Choose a macOS app to run, try an interaction and explore the source and tests.</p>}
    <AppFinder hidden={!!selected} />
    {selected ? <Walkthrough key={selected.key} app={selected} /> : <>
      <p className="app-setup">Run <code>bun run start --list</code> in the <GuideLink id="setup">SDK checkout</GuideLink> to list all examples. Scope, Lumen and Relay need a Mac with Metal support.</p>
      {/* The static page, Markdown export and no-script reader include every
          walkthrough. After hydration, each link opens a single example. */}
      {apps.map(app => <Fragment key={app.key}>
        <h2 id={app.id} hidden={ready}>{app.name}</h2>
        <Walkthrough app={app} hidden={ready} />
      </Fragment>)}
    </>}
  </article>;
}
