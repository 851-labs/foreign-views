import type { Notes } from "../notes"
import { toolkitFor, type ComponentName } from "../../../../packages/core/src/toolkit"

const link = (title: string, source: string) => ({ title, source })
const sample = (code: string, note?: string, language: "ts" | "tsx" = "ts") =>
  [{ language, code, ...(note && { note }) }]
const component = (name: string) => ({
  title: name + " props and examples",
  id: "api-components-" + name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase(),
})

// The two adapters expose the same native contract. Link each to a real use
// and keep the complete, renderer-specific examples on the component page.
type Use = ReturnType<typeof link>
function tag(name: ComponentName, summary: string, react: Use, solid = react): Notes {
  const page = component(name)
  const toolkit = toolkitFor(name)
  return {
    [toolkit + "/react." + name]: { summary, links: [page, react] },
    [toolkit + "/solid." + name]: { summary, links: [page, solid] },
  }
}

const pulse = (title: string, line: number) => link(title, "apps/pulse/src/App.tsx#L" + line)
const signals = (title: string, line: number) => link(title, "apps/pulse-solid/src/App.tsx#L" + line)
const mail = (title: string, line: number) => link(title, "apps/mail/src/Mailboxes.tsx#L" + line)
const tools = (title: string, line: number) => link(title, "apps/mail/src/controls.tsx#L" + line)
const library = (line: number) => link("Library in Solid", "packages/core/tests/navigation.test.tsx#L" + line)
const fixture = (title: string, line: number) => link(title, "packages/solid/tests/fixtures/Renderer.tsx#L" + line)
const renderer = (title: string, line: number) => link(title, "packages/solid/tests/renderer.test.ts#L" + line)
const compiler = (title: string, line: number) => link(title, "packages/solid/tests/compiler.test.ts#L" + line)
const upstream = (path: string) => ({
  title: "Solid 1.9.21 declarations",
  url: "https://cdn.jsdelivr.net/npm/solid-js@1.9.21/types/" + path + ".d.ts",
})

const reactRows = link("Relay’s satellite rows", "apps/relay/src/Catalog.tsx#L80")
const solidRows = fixture("Rows that track their item and index", 50)
const reactPanel = link("Swatchbook’s React panel", "apps/swatchbook/src/panels/React.tsx#L10")
const solidPanel = link("Swatchbook’s Solid panel", "apps/swatchbook/src/panels/Solid.tsx#L11")
const commandRefs = link("Commands through both kinds of ref", "packages/core/tests/commands.test.tsx#L44")
const solidEntry = link("Pulse’s Solid entry", "apps/pulse-solid/src/main.ts#L5")
const solidPragma = "/** @jsxImportSource @foreign-views/solid */\n"
const rows = "Use a finite `rowHeight` of at least one point. By default, only the visible range and nearby rows stay mounted. Keep durable state above `List` or set `windowed={false}` to retain every row."
const hot = "Choose a unique key for each mounted value. A development reload skips ambiguous keys. Bump the positive integer version when the data format changes. Restarting the app clears the saved state."
const handle = "The returned handle exposes `render`, `report` and `close`. Closing the window unmounts the tree and ends the Bun app."
const host = "Use in a standalone entry with a native host. Running it opens a macOS window."
const packets = "The encoder reuses its buffer. Copy each packet with `bytes.slice()` if you need it after the next commit."
const panel = "Use as the single entry for a Swift-owned panel. The host sends a string and receives a JSON message when the button is pressed."

export const jsx: Notes = {
  ...tag("SplitView", "Use as the window root. Put the optional toolbar and sidebar before the resizable content panes.",
    link("Mail’s three columns", "apps/mail/src/App.tsx#L116"), library(35)),
  ...tag("SplitPane", "Wrap one content view per pane. Set `width` for the starting size and `minWidth` or `maxWidth` to constrain dragging.",
    link("Mail’s message list and detail", "apps/mail/src/App.tsx#L120"), library(43)),
  ...tag("Toolbar", "Place window commands in a `SplitView` toolbar. A single `TextField` supplies native search and a `Divider` follows a pane boundary.",
    tools("Mail’s toolbar", 42), library(36)),
  ...tag("ToolbarGroup", "Keep related buttons and menus together in a toolbar. Set `disabled` on the group when all its commands depend on a selection.",
    tools("Reply and forward commands", 77), library(37)),
  ...tag("Sidebar", "Organize a native outline inside `SplitView`. Omit `collapsed` for AppKit to manage visibility, or update it from `onCollapsedChange`.",
    mail("Mail’s controlled sidebar", 49), library(39)),
  ...tag("SidebarSection", "Group related sidebar rows under a label. Sections start open. Set `defaultExpanded={false}` to start a group closed.",
    mail("Collapsed account sections", 54), library(40)),
  ...tag("SidebarItem", "Select a row with `onPress` and `selected`. To remember an open folder across filtering, store `onExpandedChange` by folder ID and supply `expanded`.",
    mail("Nested mailboxes and context actions", 37), library(40)),
  ...tag("SidebarFooter", "Pin one view below the scrolling rows. Wrap several status indicators in a stack and give the footer enough height for the stack.",
    mail("Mail download progress", 58), library(41)),

  ...tag("VStack", "Stack views vertically. Use `align=\"leading\"` to line up a title and subtitle and `spacing` to control the gap in points.",
    pulse("Pulse title", 51), signals("Pulse title", 54)),
  ...tag("HStack", "Lay out a row of views. Set `alignY` to line up children of different heights and `spacing` for the gap between them.",
    pulse("Track controls", 82), signals("Track controls", 85)),
  ...tag("ZStack", "Layer later children over earlier ones. Use `align` and `alignY` to position an overlay against its background.",
    link("Lumen’s palette checkmark", "apps/lumen/src/App.tsx#L40")),
  ...tag("Spacer", "Let a flexible gap take the remaining space in a stack, for example between a heading and a slider.",
    pulse("Tempo control layout", 55), signals("Tempo control layout", 58)),
  ...tag("Divider", "Separate groups of views or menu commands. Use `vertical` for a rule between controls in a horizontal row.",
    link("Relay’s transport controls", "apps/relay/src/App.tsx#L144"), library(37)),
  ...tag("ScrollView", "Scroll variable-height content vertically. Native layout is lazy by default. Change the `scrollToEnd` token to follow new messages.",
    link("A growing transcript", "apps/siri/src/Transcript.tsx#L115"), fixture("A scrolling collection", 34)),
  ...tag("FixedRows", "Supply a fixed-height slice with `first` and the full `itemCount`. Use `onRange` to replace the slice as the user scrolls. `List` handles this bookkeeping for arrays.",
    link("React list implementation", "packages/swiftui/src/react-list.tsx#L25"), link("Solid list implementation", "packages/swiftui/src/solid-list.ts#L44")),

  ...tag("Text", "Display strings and numbers as children. For direct updates, supply `bind` and leave the children empty.",
    link("A label with a live binding", "packages/react/tests/bindings.test.tsx#L134"), signals("Live tempo label", 62)),
  ...tag("Symbol", "Pass an SF Symbols name to `icon`. Use `symbolSize` for the glyph and `width` to reserve space when the icon changes.",
    pulse("Track visibility icons", 85), signals("Track visibility icons", 88)),
  ...tag("Image", "Pass base64 image bytes or a base64 image data URL to `source`. Supply `accessible` when the image conveys information.",
    link("A labeled route preview", "apps/siri/src/Transcript.tsx#L62")),
  ...tag("Action", "Build a custom press target from child views. Give the entire target a `label` and update `selected` when its state changes.",
    pulse("A sequencer pad", 13), signals("A sequencer pad", 16)),
  ...tag("Button", "Handle activation with `onPress`. Text children supply the title when you omit `label`. Keep a descriptive label on icon buttons.",
    link("Relay’s zoom buttons", "apps/relay/src/App.tsx#L131"), fixture("A changing button label", 32)),
  ...tag("Menu", "Group commands as `Button` children with optional dividers. Use `variant=\"context\"` inside an `Action` or `SidebarItem` for a row menu.",
    mail("Mailbox context commands", 40)),
  ...tag("TextField", "Accept text by updating `value` in `onChange`. Edits in the same event batch reach the renderer before Return triggers `onSubmit`.",
    link("Return after an edit", "packages/react/tests/renderer.test.tsx#L152"), renderer("Filtering edits before Return", 113)),
  ...tag("Toggle", "Update the boolean `value` from `onChange` to accept a switch change. Keeping the old value restores the previous setting.",
    link("Waveform’s harmonics switch", "apps/waveform/src/App.tsx#L49"), renderer("Reverting a switch change", 119)),
  ...tag("Slider", "Keep `value` within `min` and `max`, which default to 0 and 1. Round in `onChange` for whole-number settings.",
    pulse("Tempo in beats per minute", 56), signals("Tempo in beats per minute", 59)),

  ...tag("LinearGradient", "Supply RGB colors in order from leading to trailing. Set `vertical` to run the palette from top to bottom.",
    link("Lumen’s palette previews", "apps/lumen/src/App.tsx#L41")),
  ...tag("MeshGradient", "Pair each grid point with a color. Supply at least two rows and two columns. A `Wave` coordinate lets SwiftUI animate the point.",
    link("Mesh dimension checks", "packages/core/tests/controls.test.ts#L6")),
  ...tag("MetalView", "Pass Metal shader source and update its inputs through `uniforms`. Use `onDrag` for pointer movement and `onDragEnd` for the final position.",
    link("Relay’s globe and camera", "apps/relay/src/App.tsx#L105"), renderer("Metal uniforms and drag input", 181)),
  ...tag("WebView", "Render trusted inline `html`. Enable `interactive` for scripts and send changing data through `payload` to keep the page loaded.",
    link("Relay’s telemetry chart", "apps/relay/src/Telemetry.tsx#L49"), renderer("Page messages and updates", 177)),

  "swiftui/react.List": {
    summary: "Render a keyed row for each item in the current scroll range. The child function receives the item and its zero-based index in the full array.",
    details: [rows],
    examples: sample(`import { List, Text } from "@foreign-views/swiftui/react"

export function Folders() {
  return <List data={["Inbox", "Sent"]} keyOf={name => name} rowHeight={28}>
    {(name, index) => <Text>{index + 1}. {name}</Text>}
  </List>
}`, "Render Folders inside a React window.", "tsx"),
    links: [{ title: "Lists & scrolling", id: "lists" }, reactRows, link("Row subscriptions during scrolling", "packages/react/tests/bindings.test.tsx#L113"), component("FixedRows")],
  },
  "swiftui/react.ListProps": {
    summary: "Type a reusable list with `ListProps<Item>`. Return a stable React key from `keyOf` so row identity follows the item through sorting.",
    links: [reactRows],
  },
  "swiftui/solid.List": {
    summary: "Render keyed rows with reactive item and index accessors. Read `item()` and `index()` in JSX so the same row follows replacements and moves.",
    details: [rows, "Duplicate keys in the rendered slice or an invalid height leave the previous page in place and report an error."],
    examples: sample(solidPragma + `import { List, Text } from "@foreign-views/swiftui/solid"

export function Folders() {
  return <List data={["Inbox", "Sent"]} keyOf={name => name} rowHeight={28}>
    {(name, index) => <Text>{index() + 1}. {name()}</Text>}
  </List>
}`, "Compile Folders with the Solid JSX plugin.", "tsx"),
    links: [{ title: "Lists & scrolling", id: "lists" }, solidRows, renderer("Rejected list updates", 251), component("FixedRows")],
  },
  "swiftui/solid.ListProps": {
    summary: "Type the dataset with `ListProps<Item>`. The key function receives a plain item and returns a unique string, number or bigint. The child function receives two accessors.",
    links: [solidRows, renderer("Keyed row lifetimes", 75)],
  },

  "react.runApp": {
    summary: "Open the app window and immediately render a React node. Call it inside the standalone entry’s `launch` callback.",
    details: [handle],
    examples: sample(`import { launch } from "@foreign-views/core"
import { runApp } from "@foreign-views/react"
import { Text } from "@foreign-views/swiftui/react"

const options = { title: "Inbox", width: 360, height: 240 }
launch(() => runApp(options, <Text>Ready</Text>))`, host, "tsx"),
    links: [link("Pulse’s React entry", "apps/pulse/src/main.ts#L6")],
  },
  "solid.runApp": {
    summary: "Open a window and render a zero-argument factory inside a Solid root. Pass the compiled component itself so native children are created under that root.",
    details: [handle],
    examples: sample(`import { launch } from "@foreign-views/core"
import { runApp } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

const options = { title: "Inbox", width: 360, height: 240 }
const App = () => Text({ children: "Ready" })
launch(() => runApp(options, App))`, host),
    links: [solidEntry],
  },
  "react.openWindow": {
    summary: "Create the window before choosing the first React node. Reuse the handle across edits and call `render` with each new element.",
    details: [handle],
    examples: sample(`import { launch } from "@foreign-views/core"
import { openWindow } from "@foreign-views/react"
import { Text } from "@foreign-views/swiftui/react"

launch(() => {
  const app = openWindow({ title: "Inbox", width: 360, height: 240 })
  app.render(<Text>Ready</Text>)
})`, host, "tsx"),
    links: [link("React refresh in one window", "tools/cli/dev.ts#L60-L71")],
  },
  "solid.openWindow": {
    summary: "Create a window and call `render` when the Solid factory is ready. A successful replacement disposes the previous component tree.",
    details: [handle],
    examples: sample(`import { launch } from "@foreign-views/core"
import { openWindow } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

launch(() => {
  const app = openWindow({ title: "Inbox", width: 360, height: 240 })
  app.render(() => Text({ children: "Ready" }))
})`, host),
    links: [link("Render a compiled entry", "packages/solid/src/dev.ts#L10"), renderer("Recover from a failed replacement", 200)],
  },
  "solid.View": {
    summary: "Type a zero-argument function that returns native Solid JSX. Pass the function to `render`, `runApp` or `mount` so it runs inside the renderer’s context.",
    links: [solidEntry, link("Rendering a compiled view", "tools/check/native/swiftui.ts#L83")],
  },

  "react.createRoot": {
    summary: "Connect React to a custom packet receiver. Render a node, dispatch input batches and call `unmount()` to release the tree and effects.",
    details: [packets],
    examples: sample(`import { createRoot } from "@foreign-views/react"
import { Text } from "@foreign-views/swiftui/react"

const packets: Uint8Array[] = []
const root = createRoot(bytes => packets.push(bytes.slice()))
root.render(<Text>Inbox</Text>)
root.unmount()`, "Run in a Bun test without opening a window.", "tsx"),
    links: [link("Pulse’s React packet receiver", "benchmarks/compare-apps.ts#L26")],
  },
  "solid.createRoot": {
    summary: "Connect Solid to a custom packet receiver. Render a factory and send events to `dispatch`. Unmounting releases the Solid owner and its native children.",
    details: [packets],
    examples: sample(`import { createRoot } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

const packets: Uint8Array[] = []
const root = createRoot(bytes => packets.push(bytes.slice()))
root.render(() => Text({ children: "Inbox" }))
root.unmount()`, "Run in a Bun test without opening a window."),
    links: [link("Pulse’s Solid packet receiver", "benchmarks/compare-apps.ts#L33"), renderer("Retry a rejected commit", 275)],
  },
  "react.mount": {
    summary: "Render a React node in memory. Send input by control label, inspect labels or packets after each edit and call `unmount()` in cleanup.",
    examples: sample(`import { Button } from "@foreign-views/swiftui/react"
import { mount } from "@foreign-views/react/testing"

let presses = 0
const ui = mount(<Button label="Add" onPress={() => presses++} />)
try {
  ui.send("Add", "press")
  console.log(presses) // 1
} finally { ui.unmount() }`, "Run with Bun in a TSX test. No window opens.", "tsx"),
    links: [link("Mixer input tests", "packages/react/tests/renderer.test.tsx#L24")],
  },
  "solid.mount": {
    summary: "Run a view factory in memory. The returned test root records commits, packets and errors. Call `unmount()` to dispose subscriptions.",
    examples: sample(`import { Button } from "@foreign-views/swiftui/solid"
import { mount } from "@foreign-views/solid/testing"

let presses = 0
const ui = mount(() => Button({ label: "Add", onPress: () => presses++ }))
try {
  ui.send("Add", "press")
  console.log(presses) // 1
} finally { ui.unmount() }`, "Run in a Bun test. Use compileSolid for a TSX fixture."),
    links: [renderer("Mount a compiled component", 17), compiler("Shared test context", 75)],
  },
  "react.createTestClock": {
    summary: "Inject a deterministic clock into a component that schedules work. Advancing time flushes React updates and passive effects after each due callback.",
    details: ["The clock starts at zero milliseconds and leaves global timers alone. Check `pending` after unmount to catch a missing cleanup."],
    examples: sample(`import { createTestClock } from "@foreign-views/react/testing"

const clock = createTestClock()
let beats = 0
const stop = clock.every(125, () => beats++)
clock.advanceBy(250)
stop()
console.log(beats, clock.pending) // 2 0`),
    links: [link("Inject the React clock", "apps/pulse/tests/parity.test.ts#L11"), link("Playback and timer cleanup", "apps/pulse/tests/parity.test.ts#L122")],
  },

  "react.hostComponent": {
    summary: "Bind a built-in host tag to its React props. The toolkit packages use this helper to expose typed JSX components.",
    details: ["Use the matching name and tag from `@foreign-views/core/tags`. In app code, import the ready-made binding such as `VStack` from `@foreign-views/swiftui/react`. To wrap a custom native definition, use `nativeComponent`."],
    examples: sample(`import * as tags from "@foreign-views/core/tags"
import { hostComponent } from "@foreign-views/react"

export const VStack = hostComponent("VStack", tags.VStack)`),
    links: [{ title: "VStack in React", id: "api-packages-swiftui-react--VStack" }, { title: "nativeComponent", id: "api-packages-react--nativeComponent" }],
  },
  "solid.hostComponent": {
    summary: "Bind a built-in host tag to its Solid props. The resulting component tracks prop changes inside a Foreign Views Solid root.",
    details: ["Use the matching name and tag from `@foreign-views/core/tags`. In app code, import the ready-made binding such as `VStack` from `@foreign-views/swiftui/solid`. To wrap a custom native definition, use `nativeComponent`."],
    examples: sample(`import * as tags from "@foreign-views/core/tags"
import { hostComponent } from "@foreign-views/solid"

export const VStack = hostComponent("VStack", tags.VStack)`),
    links: [{ title: "VStack in Solid", id: "api-packages-swiftui-solid--VStack" }, { title: "nativeComponent", id: "api-packages-solid--nativeComponent" }],
  },
  "react.nativeComponent": {
    summary: "Turn an installed native definition into a typed React component. Create it once at module scope to keep its identity stable across renders.",
    details: ["Use the definition’s props, events and named slots. For a view with commands, call them through a mounted ref."],
    examples: sample(`import { button } from "@foreign-views/appkit"
import { nativeComponent } from "@foreign-views/react"

const Save = nativeComponent(button)
export const Footer = () => <Save title="Save" onPress={() => console.log("Saved")} />`, "The host must include the AppKit button definition.", "tsx"),
    links: [link("Swatchbook’s AppKit controls", "apps/swatchbook/src/panels/React.tsx#L7"), commandRefs],
  },
  "solid.nativeComponent": {
    summary: "Wrap an installed native definition as a typed Solid component. Read signals in JSX props so changes update the mounted native instance.",
    details: ["Use a callback ref for a command handle. Wait until the view is mounted before sending commands."],
    examples: sample(solidPragma + `import { button } from "@foreign-views/appkit"
import { nativeComponent } from "@foreign-views/solid"

const Save = nativeComponent(button)
export const Footer = () => <Save title="Save" onPress={() => console.log("Saved")} />`, "The host must include the AppKit button definition.", "tsx"),
    links: [link("Swatchbook’s AppKit controls", "apps/swatchbook/src/panels/Solid.tsx#L8"), commandRefs],
  },
  "react.embed": {
    summary: "Register a React panel in Swift’s JavaScriptCore host. Each input update renders the component with new props. Send JSON messages from event handlers.",
    examples: sample(`import { Button } from "@foreign-views/swiftui/react"
import { embed } from "@foreign-views/react/embedded"

embed<string, { save: string }>(({ input, send }) =>
  <Button label={input} onPress={() => send({ save: input })} />
)`, panel, "tsx"),
    links: [reactPanel],
  },
  "solid.embed": {
    summary: "Register a Solid panel in Swift’s JavaScriptCore host. Read `props.input` inside JSX or an event handler so later updates from Swift reach the same component.",
    examples: sample(solidPragma + `import { Button } from "@foreign-views/swiftui/solid"
import { embed } from "@foreign-views/solid/embedded"

embed<string, { save: string }>(props =>
  <Button label={props.input} onPress={() => props.send({ save: props.input })} />
)`, panel, "tsx"),
    links: [solidPanel],
  },

  "react.useHotState": {
    summary: "Use a React state tuple whose last committed value survives a development remount. The initial value can be a lazy initializer.",
    details: [hot],
    examples: sample(`import { useHotState } from "@foreign-views/react"
import { TextField } from "@foreign-views/swiftui/react"

export function Draft() {
  const [text, setText] = useHotState("compose/body", "")
  return <TextField label="Draft" value={text} onChange={setText} />
}`, "Mount Draft in a development window and edit the component after typing.", "tsx"),
    links: [link("Conversation layout preference", "apps/siri/src/History.tsx#L56"), link("Hook changes and versions", "packages/react/tests/session.test.ts#L10")],
  },
  "solid.createHotSignal": {
    summary: "Create a signal inside a Solid component. A development reload can restore its last value when it replaces the component’s owner.",
    details: [hot],
    examples: sample(solidPragma + `import { createHotSignal } from "@foreign-views/solid"
import { TextField } from "@foreign-views/swiftui/solid"

export function Draft() {
  const [text, setText] = createHotSignal("compose/body", "")
  return <TextField label="Draft" value={text()} onChange={setText} />
}`, "Mount Draft in a development window and edit the component after typing.", "tsx"),
    links: [signals("Preserve tempo and playback", 26), link("Signal restoration and cleanup", "packages/solid/tests/session.test.ts#L45")],
  },
  "solid.createHotState": {
    summary: "Rebuild an owner’s state from plain data during development reloads. The create callback receives the saved or initial value. The capture callback converts the current state back to data.",
    details: [hot],
    examples: sample(solidPragma + `import { createStore } from "solid-js/store"
import { createHotState } from "@foreign-views/solid"
import { Button } from "@foreign-views/swiftui/solid"

export function Counter() {
  const [state, set] = createHotState("counter", { total: 0 },
    initial => createStore(initial),
    ([store]) => ({ total: store.total }))
  return <Button onPress={() => set("total", n => n + 1)}>{state.total}</Button>
}`, "Use the Solid compiler so the store and the renderer share one runtime.", "tsx"),
    links: [signals("Capture the pattern as plain rows", 24), link("Store replacement and versions", "packages/solid/tests/session.test.ts#L9")],
  },

  "solid.JSX": {
    summary: "Provides the element and children types for Solid TSX. Use uppercase native components. The JSX runtime and development runtime paths expose the same namespace.",
    details: ["Put the import-source pragma at the top of the file for TypeScript. The Foreign Views Solid compiler transforms JSX into component calls."],
    examples: sample(solidPragma + `import { type JSX } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

export function Heading(): JSX.Element {
  return <Text weight="bold">Inbox</Text>
}`, "Save in a Solid TSX module.", "tsx"),
    links: [signals("Pulse’s JSX import source", 1), compiler("Compile native JSX", 36)],
  },
  "solid.runtime": {
    summary: "Use the Solid client runtime in Bun code that runs outside the JSX compiler, including renderer tests. This keeps signals, effects and the renderer in the same reactive graph.",
    details: ["The module exports the runtime object. It selects the production client when `NODE_ENV` is `production` and the development client otherwise. In compiled components, import from `solid-js` directly."],
    examples: sample(`import { createSignal } from "@foreign-views/solid/client"

const [count, setCount] = createSignal(0)
setCount(n => n + 1)
console.log(count()) // 1`),
    links: [renderer("Client imports in Bun tests", 7), upstream("index")],
  },
  "solid.createComponent": {
    summary: "Instantiate a component inside a Solid view factory when writing plain TypeScript. Pass changing values as getters so the component can track them.",
    examples: sample(`import { createComponent } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"
import { createSignal } from "@foreign-views/solid/client"
import { mount } from "@foreign-views/solid/testing"

const [name, rename] = createSignal("Inbox")
const ui = mount(() => createComponent(Text, { get children() { return name() } }))
rename("Sent")
console.log(ui.labels()) // ["Sent"]
ui.unmount()`),
    links: [renderer("Instantiate a compiled component", 17), upstream("render/component")],
  },
  "solid.effect": {
    summary: "The Solid compiler’s alias for `createRenderEffect`. It runs during rendering and tracks reactive reads. Create it under an owner so disposal stops further updates.",
    examples: sample(`import { effect } from "@foreign-views/solid"
import { createRoot, createSignal } from "@foreign-views/solid/client"

const [count, setCount] = createSignal(0)
const dispose = createRoot(stop => {
  effect(() => console.log(count()))
  return stop
})
setCount(1)
dispose()`, "A Bun test logs 0 and 1. The client root owns this effect."),
    links: [link("Track native prop getters", "packages/solid/src/components.ts#L31"), upstream("reactive/signal")],
  },
  "solid.memo": {
    summary: "Return an accessor for a cached calculation. Read signals inside the callback and call the accessor to get the current result.",
    examples: sample(solidPragma + `import { memo } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

export function Duration(props: { bpm: number }) {
  const stepMs = memo(() => 15000 / props.bpm)
  return <Text>{stepMs()} ms</Text>
}`, "Use in a Solid TSX module with a positive tempo.", "tsx"),
    links: [link("Derived row accessors", "packages/swiftui/src/solid-list.ts#L39"), upstream("reactive/signal")],
  },
  "solid.mergeProps": {
    summary: "Combine defaults with reactive props while preserving getters. A later defined value wins. Reading the merged property tracks its current source.",
    examples: sample(solidPragma + `import { mergeProps } from "@foreign-views/solid"
import { Text } from "@foreign-views/swiftui/solid"

export function Heading(props: { size?: number }) {
  const style = mergeProps({ size: 18 }, props)
  return <Text size={style.size}>Inbox</Text>
}`, "Use in a Solid TSX module.", "tsx"),
    links: [link("Forward styles and reactive row data", "packages/swiftui/src/solid-list.ts#L44"), upstream("render/component")],
  },

  "solid.SolidApp": {
    summary: "The source entry for `runSolid` and `devSolid` exports a default component and named `windowOptions`. Both runners validate these exports before rendering.",
    links: [signals("Pulse’s window options and component", 12), link("Entry validation", "packages/solid/src/refresh.ts#L7")],
  },
  "solid.ModuleCache": {
    summary: "Keep compiled exports by absolute module path across calls to `compileSolid`. A matching compiled string reuses the exports when the call has no `hot` callback.",
    details: ["Use a fresh map when a test needs module initialization to run again. The development watcher stages a copy so failed edits leave the working cache intact."],
    links: [link("Stage a reload cache", "packages/solid/src/refresh.ts#L53"), compiler("Recover from a failed edit", 151)],
  },
  "solid.compileSolid": {
    summary: "Compile and evaluate a Solid module in Bun. The result includes its exports under `app` and a set of imported source and asset paths under `files`.",
    details: ["Use a component module for headless tests. Top-level code runs during evaluation. A generic argument describes additional exports to TypeScript."],
    examples: sample(`import { createComponent } from "@foreign-views/solid"
import { compileSolid } from "@foreign-views/solid/compiler"
import { mount } from "@foreign-views/solid/testing"

const { app } = await compileSolid("apps/pulse-solid/src/App.tsx")
const ui = mount(() => createComponent(app.default, {}))
try {
  ui.send("Clear", "press")
  console.log(ui.labels().includes("0 active pads")) // true
} finally { ui.unmount() }`, "Run with Bun from the SDK root. No window opens."),
    links: [compiler("Compiled assets and file tracking", 56), renderer("Type extra fixture exports", 11)],
  },
  "solid.solidPlugin": {
    summary: "Add the native JSX transform to a custom Bun build. The plugin resolves shared Solid client imports and loads local HTML, text, JSON and Metal assets.",
    details: ["The default mode shares the existing renderer and test context. Use `standalone: true` to bundle the renderer and production client into the output."],
    examples: sample(`import { solidPlugin } from "@foreign-views/solid/compiler"

const files = new Set<string>()
await Bun.build({
  entrypoints: ["apps/pulse-solid/src/App.tsx"],
  target: "bun",
  plugins: [solidPlugin({ files })]
})
console.log(files)`, "Run from the SDK root. This builds in memory and lists the inputs."),
    links: [link("JavaScriptCore build plugin", "tools/cli/embed.ts#L31-L32"), compiler("Shared test context", 75)],
  },
  "solid.buildSolid": {
    summary: "Compile a standalone `main.ts` entry into a minified Bun executable at `outfile`. The returned build metafile lets the release tool select native features.",
    details: ["The macOS app still needs its native host library, resources and signature. Use the release tool for the complete bundle."],
    examples: sample(`import { buildSolid } from "@foreign-views/solid/compiler"

const graph = await buildSolid("apps/pulse-solid/src/main.ts", ".build/PulseSolid")`,
      "Run with Bun from the SDK root to write the executable without launching it."),
    links: [link("Stage the executable and native host", "tools/cli/release/release.ts#L51-L65"), solidEntry],
  },
  "solid.runSolid": {
    summary: "Compile a source component once and open its native window without a watcher. Await the returned window handle to render again, report an error or close the app.",
    examples: sample(`import { launch } from "@foreign-views/core"
import { runSolid } from "@foreign-views/solid/dev"

await launch(() => runSolid("apps/pulse-solid/src/App.tsx"))`, "Use a Bun entry at the SDK root with a built native host. This opens Pulse."),
    links: [compiler("Launch a Solid source file", 286), signals("Pulse’s source module", 12)],
  },
  "solid.devSolid": {
    summary: "Watch a Solid source entry and its imports in one native window. The returned cleanup function stops watching. Restart the runner after changing window options.",
    examples: sample(`import { launch, startHotSession } from "@foreign-views/core"
import { devSolid } from "@foreign-views/solid/dev"

await launch(() => {
  startHotSession()
  return devSolid("apps/pulse-solid/src/App.tsx")
})`, "Use a Bun development entry at the SDK root with a built native host. This opens Pulse and watches edits."),
    links: [link("The SDK’s development runner", "tools/cli/dev.ts#L54-L59"), compiler("Refresh after a broken save", 151)],
  },
}
