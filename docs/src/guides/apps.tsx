import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";

export default function Apps() {
  return (
    <article id="apps">
      <h1>Apps</h1>
      <p>After <GuideLink id="setup">setup</GuideLink>, launch any app from the repository root. For Bun windows, use <code>bun run dev</code> followed by the app name to edit a running demo. Rebuild Swatchbook after changing its scripts.</p>

      <h2 id="logbook">Logbook</h2>
      <p>Explore 100,000 synthetic records in a window built entirely with AppKit. Filter by level, type a query and move through the results with the arrow keys. Press <kbd>⌘ O</kbd> to open your own UTF-8 log or JSON Lines file. The app reads it locally.</p>
      <Screenshot name="Logbook" file="logbook-window.jpg" width={1800} height={1086}
        alt="AppKit toolbar, filtered log table and a selected record in the detail reader" />
      <Snippet>{`bun run logbook`}</Snippet>
      <p>Press <kbd>⇧ ⌘ M</kbd> to try a million rows. Use First, Middle and Last, or press <kbd>⌘ L</kbd> to enter a line number. The footer tracks how many rows the app has read. Choose Back to logs to restore your search.</p>
      <Screenshot name="Logbook" file="logbook-paged-window.jpg" width={1800} height={1086}
        alt="The millionth record in Logbook is selected. Only 320 records have been read." />
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/logbook/App.ts">TypeScript view</a> · <GuideLink id="native-table">Table example</GuideLink> · <GuideLink id="text-edits">Native editing</GuideLink></p>
      <h2 id="scope">Scope</h2>
      <p>Rotate the Metal knot, choose a preset and change the ribbon width. Press Space to pause. Click the speedometer for a SwiftUI popover and the swatch for an AppKit color well. Press <kbd>⌘ 0</kbd> to center the camera or <kbd>⇧ ⌘ S</kbd> to save a PNG.</p>
      <Screenshot name="Scope" file="scope-window.jpg" width={1800} height={1213}
        alt="A trefoil drawn in Metal, with an AppKit preset list and SwiftUI playback bar" />
      <Snippet>{`bun run scope`}</Snippet>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/App.ts">TypeScript view</a> · <GuideLink id="hybrid">Hosting</GuideLink> · <GuideLink id="module-slots">Named slots</GuideLink></p>

      <h2 id="swatchbook">Swatchbook</h2>
      <p>Design a gradient in a Swift app with two TypeScript color editors. Drag a slider, switch to React or Solid, then press <kbd>⌘ R</kbd> to reverse the colors. Swift owns the colors across renderer changes. Drag the dial or use the arrow keys to set the angle. Choose a preset with <kbd>⌘ 1</kbd> through <kbd>⌘ 6</kbd>. Press <kbd>⌘ P</kbd> for a clean preview and <kbd>⇧ ⌘ C</kbd> to copy the SwiftUI code.</p>
      <Screenshot name="Swatchbook" file="swatchbook-window.jpg" width={1800} height={1311}
        alt="A pink and orange gradient above two independently mounted native editors" />
      <Snippet>{`bun run swatchbook`}</Snippet>
      <p className="references"><GuideLink id="embedded">Embed in SwiftUI</GuideLink> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/swatchbook/Sources/Editor.swift">Swift host</a> · <a href="https://github.com/851-labs/foreign-views/tree/main/apps/swatchbook/panels">All three implementations</a></p>

      <h2 id="tidepool">Tidepool</h2>
      <p>Drag across a day of simulated tides. Use the arrow keys to move in 15-minute steps. Change harbors with <kbd>⌘ 1</kbd> through <kbd>⌘ 3</kbd> or choose a tide in the Harbor menu. The fictional harbors use a mathematical curve and require no network or location access.</p>
      <Screenshot name="Tidepool" file="tidepool-window.jpg" width={1800} height={1218}
        alt="Swift Chart of simulated tides at Cypress Cove at 13:30, with four upcoming and past tide times" />
      <Snippet>{`bun run tidepool`}</Snippet>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/tidepool/App.ts">TypeScript view</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/tidepool/native/TidePlot.swift">Swift Chart</a> · <GuideLink id="module-records">Records and arrays</GuideLink></p>

      <h2 id="folio">Folio</h2>
      <p>Open an illustrated PDF in a TypeScript reader. Press <kbd>⌘ F</kbd>, enter <strong>current</strong> and press Return to step through three matches. Bookmark a page with <kbd>⌘ D</kbd>. Press <kbd>⌘ L</kbd> to focus PDFKit and turn the page with the arrow keys. Use <kbd>⇧ ⌘ S</kbd> to save a copy of the sample.</p>
      <Screenshot name="Folio" file="folio-window.jpg" width={1800} height={1180}
        alt="An illustrated sea nettle inside a PDFKit reader with six thumbnail previews" />
      <Snippet>{`bun run folio
bun run check:folio`}</Snippet>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/folio.md">Reader architecture</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/folio/App.ts">TypeScript view</a> · <GuideLink id="module-services">Swift service</GuideLink></p>

      <h2 id="pulse">Pulse</h2>
      <p>React and Solid both implement this silent light sequencer. Each version starts paused with 24 of 64 pads lit and the tempo set to 108 BPM. Both versions produced the same window snapshot.</p>
      <Screenshot name="Pulse" file="pulse-window.jpg" width={1680} height={907}
        alt="Pulse’s four colored tracks, 16 steps, tempo slider, and transport controls" />
      <p>Build and open the React app.</p>
      <Snippet>{`bun run pulse`}</Snippet>
      <p>Run its Solid counterpart in another terminal.</p>
      <Snippet>{`bun run pulse-solid`}</Snippet>
      <p>Turn off the first Coral pad. The count drops to 23. Mute the Mint track with its eye button and the count drops to 15. Press Space to play or pause. <strong>Shift</strong> rotates the pattern one step and <strong>Reset</strong> restores the opening state.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/App.tsx">React view</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse-solid/App.tsx">Solid view</a> · <GuideLink id="compare">Compare updates</GuideLink> · <GuideLink id="desktop-releases">Compare release builds</GuideLink></p>

      <h2 id="mail">Mail</h2>
      <p>Mail builds a native three-column window in React. <code>SplitView</code> hosts a <code>Sidebar</code> and two resizable panes. <code>Toolbar</code> puts grouped actions and search in the window’s title bar. AppKit manages the glass, overflow and row selection. The demo uses local messages and contains no Swift code.</p>
      <Screenshot name="Mail" file="mail-window.jpg" width={1680} height={1054}
        alt="Mailboxes, message list, and reading pane in the native Mail demo" />
      <Snippet>{`bun run mail`}</Snippet>
      <p>Press <kbd>⌘ F</kbd> to search, open a message, and reply with <kbd>⌘ R</kbd>. Move a message to the trash and undo with <kbd>⌘ Z</kbd>. Use <kbd>⌘ N</kbd> to compose a local message.</p>
      <h3 id="mail-appkit">Swap the message list</h3>
      <p>Click <strong>Downloading Messages</strong>, open a message, then choose <strong>… → Use AppKit List</strong> at the top of the middle column. The reader stays open. Search for <code>miller</code> and press Return to transfer focus to the results. Use the arrow keys or right-click a row. Switch back with the same menu.</p>
      <Screenshot name="AppKit list" file="mail-appkit-window.jpg" width={1800} height={1129}
        alt="A message selected in the AppKit table next to Mail’s SwiftUI reader" />
      <p>The SDK’s AppKit summary list owns row reuse and keyboard selection. React supplies the messages and menu actions. Selecting a row updates a small configuration record. Scrolling stays in AppKit.</p>
      <Snippet>{`FOREIGN_VIEWS_MAIL_TABLE=1 bun run dev mail
bun run check:mail`}</Snippet>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/docs/navigation.md">Toolbars and sidebars</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/docs/mail-table.md">Summary list walkthrough</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/App.tsx">Mail view</a> · <GuideLink id="menus">Native menus</GuideLink> · <GuideLink id="inputs">Text fields</GuideLink></p>

      <h2 id="siri">Siri</h2>
      <p>Search conversation history and explore a local assistant mockup. Replies, attachments, routes, and calendar cards use built-in samples. The demo has no access to the microphone, your calendar, or location data.</p>
      <Screenshot name="Siri" file="siri-window.jpg" width={1680} height={1446}
        alt="Siri’s conversation history and a sample route to a reading meetup" />
      <Snippet>{`bun run siri`}</Snippet>
      <p>Press <kbd>⌘ N</kbd> and ask about a calendar event or directions. Open a card or attach a sample photo. The microphone button inserts a sample phrase. Search with <kbd>⌘ F</kbd> or right-click a conversation to pin or delete it. In development, <GuideLink id="draft-react">keyed state</GuideLink> preserves conversation history, unsent drafts, and your selection across edit-time remounts.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/siri/App.tsx">Siri view</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/siri/model.ts">Sample responses</a> · <GuideLink id="scrollview">Scrolling</GuideLink></p>

      <h2 id="lumen">Lumen</h2>
      <p>In this generative art studio, a WebKit curve editor and native sliders both update a Metal shader through React state.</p>
      <Screenshot name="Lumen" file="lumen-window.jpg" width={1680} height={1114}
        alt="Lumen’s Silk drift artwork next to the native sliders and web curve editor" />
      <Snippet>{`bun run dev lumen`}</Snippet>
      <p>Press Space to pause. Drag a point on the flow curve, then drag the artwork itself. The animation stays frozen while the shader responds to edits. Center the artwork with <kbd>⌘ 0</kbd>. Use <kbd>⇧ ⌘ S</kbd> to export the current frame without the controls.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/App.tsx">React view</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/curve.html">Curve editor</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/silk.metal">Shader</a></p>

      <h2 id="relay">Relay</h2>
      <p>Explore a synthetic satellite catalog with a windowed list, a Metal globe, and a WebKit telemetry chart. The header shows the current load on the bridge.</p>
      <Screenshot name="Relay" file="relay-window.jpg" width={1680} height={1132}
        alt="Relay displaying a selected orbit, a live chart, and a synthetic satellite catalog" />
      <Snippet>{`bun run dev relay`}</Snippet>
      <p>Choose <strong>10K</strong>, search for <code>Orion-1250</code>, and press Return. Star the result with <kbd>⌘ D</kbd>, clear the search, and center the globe on the satellite. Drag to rotate the globe. Use <kbd>⌘ 0</kbd> to reset the camera. Enable <strong>Burst</strong> to compare the cost of mounting every row with the default windowed list.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/relay/App.tsx">React view</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/apps/relay/Catalog.tsx">Catalog</a> · <GuideLink id="relay-load">Stress test</GuideLink></p>

      <h2 id="waveform">Waveform</h2>
      <p>Change the cycle count or toggle <strong>Harmonics</strong>. SwiftUI handles the controls, Bun computes the paths and a single WebKit view draws the SVG.</p>
      <Screenshot name="Waveform" file="waveform-window.png" width={1096} height={792}
        alt="Waveform with a blue and violet three-cycle curve above the Harmonics switch and cycle controls" />
      <Snippet>{`bun run waveform`}</Snippet>
      <p>Use <code>bun run dev waveform</code> for live edits.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/apps/waveform/App.tsx">React view</a> · <GuideLink id="local-html">Local HTML</GuideLink></p>

      <h2 id="inspect-demo">Inspector</h2>
      <p>Open <GuideLink id="inspector">the native Inspector</GuideLink> beside a development build to see its control hierarchy, view updates, and input events as you interact with it.</p>
    </article>
  );
}
