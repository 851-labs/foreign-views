import { windowTargets, type targets } from "../../tools/cli/targets";

export type AppKey = keyof typeof targets;
type Renderer = "AppKit" | "React" | "Solid";
type Runtime = "Bun" | "JavaScriptCore";

interface Demo {
  name: string;
  task: string;
  description: string;
  capabilities: string[];
  renderers: Renderer[];
  terms: string;
  source: string;
  test: string;
  image: { file: string; alt: string; width: number; height: number };
}

const pulse = {
  capabilities: ["State & timers", "Keyboard shortcuts"],
  test: "pulse/tests/parity.test.ts",
  image: {
    file: "pulse-window.jpg", width: 1680, height: 907,
    alt: "Pulse’s four colored tracks, 16 steps, tempo slider and playback controls",
  },
};

// Keep one entry per launch target. Both Pulse implementations use the same parity test.
const demos: Record<AppKey, Demo> = {
  mail: {
    name: "Mail", task: "Build a three-column inbox",
    description: "React supplies the messages. AppKit manages the toolbar, sidebar and resizable panes. All messages stay local.",
    capabilities: ["Navigation", "Lists & tables", "Menus", "Search"], renderers: ["React"],
    terms: "SplitView SidebarItem SidebarSection Toolbar SummaryList AppKit list context menu undo mailboxes disclosure",
    source: "src/Mailboxes.tsx", test: "mail/tests/App.test.tsx",
    image: {
      file: "mail-window.jpg", width: 1680, height: 1054,
      alt: "Mailboxes, message list and reading pane in the native Mail demo",
    },
  },
  logbook: {
    name: "Logbook", task: "Page through a million rows",
    description: "An AppKit table filters 100,000 local sample records. A separate paged table reads a million-row log in small batches.",
    capabilities: ["Lists & tables", "Search", "Menus"], renderers: ["AppKit"],
    terms: "NSTableView NSSearchField paged table logs files JSON Lines UTF-8",
    source: "src/App.ts", test: "logbook/tests/App.test.ts",
    image: {
      file: "logbook-window.jpg", width: 1800, height: 1086,
      alt: "AppKit toolbar, filtered log table and selected record in the detail reader",
    },
  },
  pulse: {
    ...pulse, name: "Pulse", task: "Drive a sequencer with hooks",
    description: "React hooks control a silent 64-pad light sequencer. It starts paused at 108 BPM with 24 active pads.",
    renderers: ["React"], terms: "useState useEffect test clock playback tempo pads slider animation",
    source: "src/App.tsx",
  },
  "pulse-solid": {
    ...pulse, name: "Pulse Solid", task: "Update pads with signals",
    description: "Solid signals track playback and tempo. A store holds the same four tracks as the React version.",
    renderers: ["Solid"], terms: "createStore createHotSignal test clock sequencer animation playback tempo slider",
    source: "src/App.tsx",
  },
  swatchbook: {
    name: "Swatchbook", task: "Embed editors in SwiftUI",
    description: "Swift owns the gradient and the window. Two TypeScript panels edit the colors independently. Rebuild after changing their scripts.",
    capabilities: ["Embedded panels", "Keyboard shortcuts"], renderers: ["AppKit", "React", "Solid"],
    terms: "ForeignView ForeignProgram ForeignViewsEmbedded Swift host bindings colors gradient",
    source: "src/Editor.swift", test: "swatchbook/tests/model.test.ts",
    image: {
      file: "swatchbook-window.jpg", width: 1800, height: 1311,
      alt: "A pink and orange gradient above two independently mounted color editors",
    },
  },
  scope: {
    name: "Scope", task: "Rotate a Metal knot",
    description: "An AppKit preset table and SwiftUI playback controls share a Metal surface. A custom Swift module provides a speed popover and color well.",
    capabilities: ["Metal", "Native modules", "Lists & tables"], renderers: ["AppKit"],
    terms: "MetalView NSTableView shader named slots playback GridInkView PlaybackRateView PNG",
    source: "src/App.ts", test: "scope/tests/App.test.ts",
    image: {
      file: "scope-window.jpg", width: 1800, height: 1213,
      alt: "A trefoil drawn in Metal with an AppKit preset list and SwiftUI playback bar",
    },
  },
  tidepool: {
    name: "Tidepool", task: "Scrub through a Swift Chart",
    description: "A Swift Charts module plots a day of simulated tides. TypeScript supplies the readings for three fictional harbors.",
    capabilities: ["Charts", "Native modules", "Menus"], renderers: ["AppKit"],
    terms: "TidePlot drag harbor records native arrays plot",
    source: "src/App.ts", test: "tidepool/tests/App.test.ts",
    image: {
      file: "tidepool-window.jpg", width: 1800, height: 1218,
      alt: "Simulated tides at Cypress Cove at 13:30 with four past and upcoming tide times",
    },
  },
  folio: {
    name: "Folio", task: "Search and bookmark a PDF",
    description: "PDFKit shows an illustrated field guide. A Swift service handles document search and thumbnail requests from TypeScript.",
    capabilities: ["Documents", "Native modules", "Search"], renderers: ["AppKit"],
    terms: "reader pages PDFKit documents bookmarks thumbnails",
    source: "src/App.ts", test: "folio/tests/App.test.ts",
    image: {
      file: "folio-window.jpg", width: 1800, height: 1180,
      alt: "An illustrated sea nettle inside a PDFKit reader with six thumbnail previews",
    },
  },
  lumen: {
    name: "Lumen", task: "Edit a shader with WebKit",
    description: "A local WebKit curve editor and native sliders both change a Metal shader through React state.",
    capabilities: ["Metal", "WebKit", "State & timers"], renderers: ["React"],
    terms: "WebView MetalView web messages uniforms art PNG export",
    source: "src/App.tsx", test: "lumen/tests/App.test.tsx",
    image: {
      file: "lumen-window.jpg", width: 1680, height: 1114,
      alt: "Lumen’s Silk drift artwork next to the native sliders and web curve editor",
    },
  },
  relay: {
    name: "Relay", task: "Track 10,000 satellites",
    description: "A windowed list, Metal globe and WebKit chart share one satellite selection. The header reports how much data crosses the bridge.",
    capabilities: ["Metal", "WebKit", "Charts", "Lists & tables", "Search"], renderers: ["React"],
    terms: "MetalView WebView telemetry globe orbit catalog burst performance 10K",
    source: "src/App.tsx", test: "relay/tests/App.test.tsx",
    image: {
      file: "relay-window.jpg", width: 1680, height: 1132,
      alt: "Relay displaying a selected orbit, live chart and synthetic satellite catalog",
    },
  },
  waveform: {
    name: "Waveform", task: "Draw an SVG with WebKit",
    description: "SwiftUI controls update a graph in a single WebView. React computes the paths and supplies the local HTML.",
    capabilities: ["WebKit", "Charts"], renderers: ["React"],
    terms: "toggle cycles harmonics SVG chart curve",
    source: "src/App.tsx", test: "waveform/tests/App.test.tsx",
    image: {
      file: "waveform-window.png", width: 1096, height: 792,
      alt: "A blue and violet three-cycle curve above the Harmonics switch and cycle controls",
    },
  },
  siri: {
    name: "Siri", task: "Keep drafts across chats",
    description: "The assistant uses built-in replies, calendar cards, routes and attachments. The microphone button inserts a sample phrase.",
    capabilities: ["Menus", "Navigation", "Search", "State & timers"], renderers: ["React"],
    terms: "chat history conversation scrollview Fast Refresh hot state",
    source: "src/App.tsx", test: "siri/tests/App.test.tsx",
    image: {
      file: "siri-window.jpg", width: 1680, height: 1446,
      alt: "Siri’s conversation history and a sample route to a reading meetup",
    },
  },
  inspector: {
    name: "Inspector", task: "Trace a native input event",
    description: "A read-only React viewer follows native controls, input events and updates in a separate development window.",
    capabilities: ["Debugging", "Lists & tables", "Search"], renderers: ["React"],
    terms: "inspect telemetry bridge hierarchy commits developer tools",
    source: "src/App.tsx", test: "inspector/tests/viewer.test.ts",
    image: {
      file: "inspector-window.jpg", width: 1680, height: 1096,
      alt: "Inspector showing Lumen’s MetalView, native hierarchy, recent updates and input events",
    },
  },
};

export const apps = (Object.keys(demos) as AppKey[]).map(key => {
  const demo = demos[key];
  const embedded = key === "swatchbook";
  const host = embedded ? "SwiftUI host" : "SDK window";
  const runtimes: Runtime[] = embedded ? ["JavaScriptCore"] : ["Bun"];
  if (windowTargets.includes(key)) runtimes.push("JavaScriptCore");
  const language = embedded ? "Swift + TypeScript" : demo.renderers.includes("AppKit") ? "TypeScript" : "TSX";
  const search = [key, demo.name, demo.task, demo.description, demo.terms, language,
    demo.renderers.includes("AppKit") ? "plain TypeScript" : "TypeScript",
    ...demo.capabilities, ...demo.renderers, ...runtimes, host, runtimes.includes("JavaScriptCore") ? "JSC" : ""]
    .join(" ").toLowerCase();
  return { ...demo, key, id: key === "inspector" ? "inspect-demo" : key, language, host, runtimes, search };
});
export type App = typeof apps[number];

export const facets = {
  capabilities: { label: "Capability", options: [...new Set(apps.flatMap(app => app.capabilities))].sort() },
  renderers: { label: "Renderer", options: ["AppKit", "React", "Solid"] },
  runtimes: { label: "Runtime", options: ["Bun", "JavaScriptCore"] },
  host: { label: "Window owner", options: ["SDK window", "SwiftUI host"] },
};

export type Filters = Partial<Record<keyof typeof facets | "query", string>>;

export function findApps(filters: Filters) {
  const words = filters.query?.toLowerCase().trim().split(/\s+/) ?? [];
  const matches = apps.filter(app =>
    (!filters.host || filters.host === app.host) &&
    (!filters.capabilities || app.capabilities.includes(filters.capabilities)) &&
    (!filters.renderers || app.renderers.some(name => name === filters.renderers)) &&
    (!filters.runtimes || app.runtimes.some(name => name === filters.runtimes)) &&
    words.every(word => app.search.includes(word)));
  const phrase = words.join(" ");
  // Prefer "Swift Charts" over an app with a chart and SwiftUI controls.
  return matches.sort((a, b) => Number(b.search.includes(phrase)) - Number(a.search.includes(phrase)));
}
