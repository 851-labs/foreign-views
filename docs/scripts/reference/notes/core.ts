import type { Notes } from "../notes";

type Note = Notes[string];

function source(title: string, file: string, line: number) {
  return { title, source: file + "#L" + line };
}

function test(title: string, file: string, line: number) {
  return source(title, "packages/core/tests/" + file, line);
}

function note(summary: string, consumer: ReturnType<typeof source>, code?: string): Note {
  return {
    summary,
    links: [consumer],
    ...(code ? { examples: [{ language: "ts" as const, code }] } : {}),
  };
}

// The tags are literal host kinds. The component pages own the JSX and constructor examples.
function tag(name: string, summary: string, consumer: ReturnType<typeof source>): Note {
  const slug = name.replace(/([A-Z][a-z]+)/g, "-$1").replace(/^-/, "").toLowerCase();
  return { summary, links: [{ id: "api-components-" + slug, title: name }, consumer] };
}

const tags: Notes = {
  "core.Action": tag("Action",
    "Use `action` for a pressable group with a custom layout. Supply a label even when its children are entirely visual.",
    source("Pulse pad with a selection state", "apps/pulse/src/App.tsx", 13)),
  "core.Button": tag("Button",
    "Use `button` for a standard press target. Text children supply its label when you omit `label`.",
    source("Mailbox context commands", "apps/mail/src/Mailboxes.tsx", 41)),
  "core.Divider": tag("Divider",
    "The `divider` kind separates content horizontally by default. Set `vertical` for a separator in a row.",
    source("Inspector status bar", "apps/inspector/src/App.tsx", 79)),
  "core.FixedRows": tag("FixedRows",
    "The `list` kind maps mounted rows to a fixed-height range. Keep `itemCount` equal to the full data size as `first` changes.",
    source("Solid range updates and row identity", "packages/solid/tests/renderer.test.ts", 75)),
  "core.HStack": tag("HStack",
    "The `hstack` kind lays children out in a row. Use `alignY` to line up children of different heights.",
    source("Pulse transport controls", "apps/pulse/src/App.tsx", 45)),
  "core.Image": tag("Image",
    "The `image` kind displays an image source inside a frame. Use `fit` to preserve the whole image or `fill` to cover the frame.",
    source("Folio page thumbnails", "apps/folio/src/App.ts", 43)),
  "core.LinearGradient": tag("LinearGradient",
    "The `gradient` kind draws an ordered strip of RGB colors. Set `vertical` to run the gradient down the view.",
    source("Lumen color strip", "apps/lumen/src/App.tsx", 41)),
  "core.Menu": tag("Menu",
    "The `menu` kind groups commands. A context menu inside a sidebar item can act on the clicked row independently of selection.",
    source("Mail actions for the clicked mailbox", "apps/mail/src/Mailboxes.tsx", 40)),
  "core.MeshGradient": tag("MeshGradient",
    "The `mesh` kind needs a rectangular grid with at least two rows and two columns. Pair each point with one RGB color.",
    test("Invalid mesh dimensions", "controls.test.ts", 4)),
  "core.MetalView": tag("MetalView",
    "Use `metal` for a custom shader surface. An `orbitOffset` reserves two adjacent uniform values for native camera control.",
    source("Relay globe and orbit controls", "apps/relay/src/App.tsx", 105)),
  "core.ScrollView": tag("ScrollView",
    "Use `scroll` to put a vertical stack in a viewport. Change `scrollToEnd` when new content should bring the last item into view.",
    source("Scrolling the Siri transcript", "apps/siri/src/Transcript.tsx", 115)),
  "core.Sidebar": tag("Sidebar",
    "The `sidebar` kind supplies a source list inside a split view. Omit `collapsed` to let AppKit manage visibility.",
    source("Mail sidebar visibility", "apps/mail/src/Mailboxes.tsx", 49)),
  "core.SidebarFooter": tag("SidebarFooter",
    "Use `sidebarFooter` to pin one child below the scrolling sidebar. Its default height is 48 points.",
    source("Mail download progress", "apps/mail/src/Mailboxes.tsx", 58)),
  "core.SidebarItem": tag("SidebarItem",
    "A `sidebarItem` can contain nested rows. Handle activation with `onPress` and track disclosure separately with `onExpandedChange`.",
    source("Mail folder and account rows", "apps/mail/src/Mailboxes.tsx", 37)),
  "core.SidebarSection": tag("SidebarSection",
    "The `sidebarSection` kind labels a group of rows. Sections start open unless you seed `defaultExpanded` or control `expanded`.",
    source("Mail account sections that start closed", "apps/mail/src/Mailboxes.tsx", 54)),
  "core.Slider": tag("Slider",
    "The `slider` kind accepts a controlled number. The value must stay between `min` and `max`, which default to 0 and 1.",
    source("Pulse tempo in whole beats per minute", "apps/pulse/src/App.tsx", 56)),
  "core.Spacer": tag("Spacer",
    "A `spacer` takes up spare space along the stack’s main axis. Place it between two groups to push them apart.",
    source("Separating the Pulse title and tempo controls", "apps/pulse/src/App.tsx", 55)),
  "core.SplitPane": tag("SplitPane",
    "Wrap one child in `splitPane`. Use `width` to set its starting width and `minWidth` and `maxWidth` to constrain resizing.",
    source("Resizable Mail message list", "apps/mail/src/App.tsx", 120)),
  "core.SplitView": tag("SplitView",
    "Use `splitView` at the window root. Place any toolbar and sidebar before the content panes.",
    source("Mail window structure", "apps/mail/src/App.tsx", 116)),
  "core.Symbol": tag("Symbol",
    "The `symbol` kind looks up an SF Symbol by name. Mark a decorative icon as `accessibilityHidden` when nearby text describes it.",
    source("Swatchbook color marker", "apps/swatchbook/src/panels/React.tsx", 13)),
  "core.Text": tag("Text",
    "A `text` node takes its label from children or a direct binding. Supplying both fails when the host samples the binding.",
    test("Conflicting text sources", "bindings.test.tsx", 8)),
  "core.TextField": tag("TextField",
    "Use `field` for controlled text input. Publish the accepted string from `onChange` so the native editor reflects any normalization.",
    source("Mail draft fields", "apps/mail/src/App.tsx", 77)),
  "core.Toggle": tag("Toggle",
    "The `toggle` kind sends a boolean to `onChange`. Store the accepted value and pass it back through `value`.",
    source("Waveform harmonics switch", "apps/waveform/src/App.tsx", 49)),
  "core.Toolbar": tag("Toolbar",
    "Place `toolbar` inside the split view to install window commands. A single text field can serve as toolbar search.",
    source("Mail toolbar and search field", "apps/mail/src/controls.tsx", 42)),
  "core.ToolbarGroup": tag("ToolbarGroup",
    "The `toolbarGroup` kind keeps related buttons and menus together inside a window toolbar.",
    source("Grouped Mail commands", "apps/mail/src/controls.tsx", 48)),
  "core.VStack": tag("VStack",
    "Use `vstack` for a column of children. Set `align` to `leading` to line up labels of different widths.",
    source("Pulse title and subtitle", "apps/pulse/src/App.tsx", 51)),
  "core.WebView": tag("WebView",
    "The `web` kind displays trusted inline HTML. Enable `interactive` when the page needs scripts or messaging.",
    source("Relay chart messages", "apps/relay/src/Telemetry.tsx", 49)),
  "core.ZStack": tag("ZStack",
    "Use `zstack` to layer children in order. Later children draw over earlier ones, so put the background first.",
    source("Lumen gradient with an overlay", "apps/lumen/src/App.tsx", 40)),
};

const inputs: Notes = {
  "core.Binding": note(
    "A read-only connection to a store. `get` reads a snapshot and `subscribe` returns cleanup. A mapped binding caches its projection until `Object.is` sees a different source value.",
    source("Project a reading into a colored label", "packages/react/tests/bindings.test.tsx", 25)),
  "core.binding": note(
    "Adapt an existing store to direct updates. Construction and `map` are lazy. Have the store notify subscribers after replacing its snapshot, and return a function that removes that subscriber.",
    test("Adapt a store and verify unsubscription", "property-bindings.test.tsx", 10),
    `import { binding } from "@foreign-views/core"

const listeners = new Set<() => void>()
let count = 0
const unread = binding(() => count, notify => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
})
const label = unread.map(n => n + " unread")
const stop = label.subscribe(() => console.log(label.get()))
count = 3
listeners.forEach(notify => notify())
stop()`),
  "core.BoundText": note(
    "A text binding can return a string, a number or an object with `text` and optional RGB `color` and `opacity`. Give each field one writer and keep opacity between 0 and 1.",
    test("Recover from conflicting opacity sources", "property-bindings.test.tsx", 87)),
  "core.ControlBindings": note(
    "Bind `selected` on `Button` or `Action` alongside `disabled` and `opacity`. A single source used for multiple fields on the same node gets one subscription.",
    test("Share one reader across control fields", "property-bindings.test.tsx", 59)),
  "core.Signal": note(
    "A writable binding. `set` updates the value synchronously and skips notifications when `Object.is` considers the values equal. Replace object snapshots when their contents change.",
    source("Repeated signal writes in a mounted React view", "packages/react/tests/bindings.test.tsx", 42)),
  "core.signal": note(
    "Create a value that can drive native properties directly. Several writes in one turn can produce one patch. Use `map` to derive a display value without rerendering the component.",
    test("Drive React and Solid from one signal", "bindings.test.tsx", 74),
    `import { signal } from "@foreign-views/core"

const level = signal(-78)
const reading = level.map(n => ({
  text: n + " dBm",
  color: n < -85 ? 0xff0080 : 0x00aaff,
}))
level.set(-90)
console.log(reading.get())`),
  "core.StyleBindings": note(
    "Use `bindProps` for direct changes to `disabled` or `opacity`. Native modules accept these bindings under `layout`. Supplying a static value for a bound field raises a conflict.",
    source("Update an AppKit control without repacking its data", "packages/appkit/tests/views.test.ts", 11)),
  "core.batchBindings": note(
    "Flush pending bindings across roots when the outermost synchronous call ends. The function returns the callback result and still flushes if the callback throws. An `await` ends the synchronous part.",
    test("Nested batches and thrown errors", "bindings.test.tsx", 74),
    `import { batchBindings, signal } from "@foreign-views/core"

const disabled = signal(true)
const opacity = signal(0.4)
batchBindings(() => {
  disabled.set(false)
  opacity.set(1)
})`),
  "core.CancelTimer": note(
    "Call the function returned by `after` or `every` to cancel future work. A repeating timer can cancel itself during its callback.",
    test("Cancel on the second tick", "clock.test.ts", 5)),
  "core.Clock": note(
    "Read `now` in elapsed milliseconds. Use `after` for a deadline or `every` for a repeating task. Inject the clock into timed components so tests can advance them deterministically.",
    source("Pulse accepts a clock for playback", "apps/pulse/src/App.tsx", 20)),
  "core.systemClock": note(
    "Uses `performance.now()` for elapsed time. Repeating timers require a positive finite period and skip missed deadlines to stay on the original beat.",
    test("Late wakeups and slow callbacks", "clock.test.ts", 70),
    `import { systemClock } from "@foreign-views/core"

const started = systemClock.now
const cancel = systemClock.every(125, () => {
  console.log(systemClock.now - started)
})
systemClock.after(1000, cancel)`),
  "core.TestClock": note(
    "A local timer queue starting at zero. `pending` counts scheduled tasks. Advance to an absolute deadline or by a duration. Moving backwards or advancing inside a callback throws.",
    test("Independent clocks and invalid advances", "clock.test.ts", 29)),
  "core.createTestClock": note(
    "Run scheduled callbacks synchronously in deadline order, breaking ties by insertion order. Each callback gets its own binding batch. The optional `flush` wrapper lets a renderer apply its updates before the next callback.",
    test("Nested callbacks at equal deadlines", "clock.test.ts", 5),
    `import { createTestClock } from "@foreign-views/core/testing"

const clock = createTestClock()
let step = 0
const stop = clock.every(125, () => { step++ })
clock.advanceBy(500)
stop()
console.log(step, clock.pending) // 4, 0`),
};

const catalog: Notes = {
  "core.ComponentProps": note(
    "Index by public component name to get that component’s props. Pass your renderer’s element type as `Child`. Use `never` for constructors that take children as a separate argument.",
    test("The same window in JSX and plain TypeScript", "navigation.test.tsx", 20),
    `import type { ComponentProps } from "@foreign-views/core"

const search: ComponentProps<never>["TextField"] = {
  label: "Filter",
  value: "",
  onChange(value) { console.log(value) },
}`),
  "core.Style": note(
    "Shared layout, color, accessibility and motion options. Dimensions use points. `hidden` removes a view from layout while retaining its state. `accessibilityHidden` leaves the layout intact.",
    test("Keep a decorative value out of an accessible group", "accessibility.test.tsx", 9)),
  "core.MetalProps": note(
    "Supply a fragment shader and optional buffers for `MetalView`. The first 16 uniform floats are available in `FVFrame.params`. Provide four floats per particle and one byte per texture pixel.",
    source("Relay shader, camera values and particle buffer", "apps/relay/src/App.tsx", 105)),
  "core.Wave": note(
    "Each mesh coordinate can be fixed or animated. Swift evaluates `base + amplitude × sin(seconds × frequency + phase)`. Frequency is in radians per second and phase defaults to zero.",
    test("Mesh grid validation", "controls.test.ts", 4),
    `import type { Wave } from "@foreign-views/swiftui"

const center: [Wave, Wave] = [
  { base: 0.5, amplitude: 0.1, frequency: Math.PI },
  0.5,
]`),
  "core.WebProps": note(
    "Provide trusted inline HTML and enable `interactive` for scripts. Pass fresh data through the `payload` string and validate any `onMessage` text before using it as application state.",
    source("Relay checks a chart index before selecting it", "apps/relay/src/Telemetry.tsx", 19)),
  "core.WindowOptions": note(
    "Set the initial window title and size in points. Choose the native host with `host` and put required views and services in `requires`. Startup fails if a required contract is missing or incompatible.",
    source("Folio window constraints and linked requirements", "apps/folio/src/App.ts", 6)),
  "core.kindsByName": note(
    "Look up the host kind for a component name, such as `TextField` → `field`. Dynamic access can keep every native feature in a release. Use individual imports from `@foreign-views/core/tags` when the names are known.",
    source("Verify native feature selection for each tag", "tools/tests/native-features.test.ts", 48)),
  "core.ComponentName": note(
    "The exact, case-sensitive keys of the built-in component catalog. Use public names such as `FixedRows` for lookups and the returned `kind` for host-tree filters.",
    test("Enumerate all public component names", "describe.test.ts", 12)),
  "core.componentNames": note(
    "Enumerate the built-in tags accepted by `describeComponent`. Renderer helpers such as `List` compose these tags and have separate APIs.",
    test("Mount the catalog examples in both renderers", "describe.test.ts", 73)),
  "core.toolkitFor": note(
    "Return the package that provides a built-in component. Append `/react` or `/solid` for JSX. Use `FixedRows` when looking up the host tag behind `List`.",
    source("Look up the toolkit in a component description", "packages/core/src/describe.ts", 103),
    `import { toolkitFor } from "@foreign-views/core/describe"

const toolkit = toolkitFor("Toolbar")
console.log("@foreign-views/" + toolkit + "/react") // @foreign-views/appkit/react`),
  "core.describeComponent": note(
    "Look up a built-in component’s props, handlers, wire encodings, example and usage notes. Unknown names throw. Check `componentNames` before accepting a name from user input.",
    test("Follow converted props to native fields", "describe.test.ts", 27),
    `import { describeComponent } from "@foreign-views/core/describe"

const toggle = describeComponent("Toggle")
console.log(toggle.props.value.wire[0].field) // checked
console.log(toggle.handlers.onChange.events) // ["toggle"]`),
  "core.Description": note(
    "A catalog entry separates props from callbacks. A prop can map to several encoded fields, and one callback can receive several native events. Structural children can have an empty `wire` list.",
    test("Check the texture fields and event names", "describe.test.ts", 12)),
  "core.Property": note(
    "Read `required` independently of the displayed TypeScript type. When present, `choices` lists accepted literal strings and `doc` supplies the declaration’s usage note.",
    test("Button choices, required handlers and shared width", "describe.test.ts", 27)),
};

const contracts: Notes = {
  "core.AppCommand": note(
    "Give each command a unique ID across the menu bar. Command is implicit in shortcuts, so `shift+s` means ⇧⌘S. Disabled commands have no active handler.",
    source("Logbook shortcuts and checked scopes", "apps/logbook/src/App.ts", 133)),
  "core.AppMenu": note(
    "Group commands, submenus and `\"separator\"` entries under a nonempty title. Give each menu at least one item and keep top-level titles unique. The system reserves `Edit` and `Window`.",
    test("File menu with a Recent submenu", "menu.test.tsx", 11)),
  "core.MenuBar": note(
    "Attach menus to the single window root. A new callback for an otherwise unchanged command takes effect without sending another packet. Stale menu generations are ignored.",
    test("Replace handlers and reject stale actions", "menu.test.tsx", 70),
    `import type { MenuBar } from "@foreign-views/core"

const menus: MenuBar = [{
  title: "File",
  items: [{
    id: "new", title: "New Draft", shortcut: "n",
    onPress() { console.log("New draft") },
  }],
}]`),
  "core.ValueType": note(
    "Native scalar declarations accept well-formed strings, booleans, finite numbers and safe integers. Use `integer` for a count that must reject fractions.",
    test("Reject invalid coordinates, IDs and labels", "records.test.ts", 84)),
  "core.PropType": note(
    "Declare a native prop or record field as a scalar, a named record or a one-dimensional array. Append `?` to make the whole field optional, as in `Point[]?`.",
    test("Nested points and optional route fields", "records.test.ts", 6)),
  "core.EventType": note(
    "Describe the payload of a native event or command. Use `void` for a signal without data. Other payloads require a concrete scalar, record or array type. An optional suffix is invalid here.",
    test("Check payload shape and command arguments", "commands.test.tsx", 17)),
  "core.Records": note(
    "Declare named data shapes local to a native contract. Start record names with a capital letter and field names with a lowercase letter. References must be acyclic and at most eight levels deep.",
    test("Reject recursive declarations and invalid fields", "records.test.ts", 57),
    `import type { Records } from "@foreign-views/core"

const records = {
  Point: { x: "number", y: "number", label: "string?" },
  Path: { start: "Point", waypoints: "Point[]" },
} as const satisfies Records`),
};

const views: Notes = {
  "core.View": note(
    "Own one node in an imperative tree. `set` merges a patch. Reorder existing children with `setChildren` to retain their handles. Detach a child before moving it to another parent. Reattaching a detached view assigns a fresh handle.",
    source("Reorder, detach and reattach a control", "packages/appkit/tests/views.test.ts", 26),
    `import { View } from "@foreign-views/core"
import { Text, VStack } from "@foreign-views/core/tags"

const status = new View(Text, { children: "Loading" })
const column = new View(VStack, { spacing: 8 }, [status])
status.set({ children: "Ready" })
console.log(column.children[0].props)`),
  "core.ModuleView": note(
    "Wrap a native definition for plain TypeScript. Its contract determines the props and command arguments. Call `command` only while mounted. A failed submission drops the command even if a later commit retries the props.",
    test("Retry state without repeating a native effect", "commands.test.tsx", 76),
    `import { ModuleView, batch, createViewRoot, defineNativeView } from "@foreign-views/core"

const meter = defineNativeView({
  name: "demo.meter@1", props: { limit: "integer" },
  events: {}, commands: { reset: "void" },
})
const view = new ModuleView(meter, { limit: 10 })
const root = createViewRoot(bytes => console.log(bytes.length))
root.render(view)
batch(() => view.command("reset"))
root.unmount()`),
  "core.SlottedView": note(
    "Create a native container with one unattached view per named slot. Pass every declared name. Use `setSlot` to replace one child while keeping the other slot groups and handles stable.",
    test("Update one slot and preserve its sibling", "slots.test.tsx", 26),
    `import { SlottedView, defineNativeView } from "@foreign-views/core"
import { Text } from "@foreign-views/swiftui"

const card = defineNativeView({
  name: "demo.card@1", props: {}, events: {},
  children: true, slots: ["title", "detail"],
})
const view = new SlottedView(card, {}, {
  title: new Text("Report"), detail: new Text("Draft"),
})
view.setSlot("detail", new Text("Ready"))`),
  "core.batch": note(
    "Group synchronous view edits, commands and direct binding writes. This alias of `batchBindings` flushes pending work as the outer call returns. Earlier writes still apply if the callback throws.",
    source("Batch layout changes on a native button", "packages/appkit/tests/views.test.ts", 16),
    `import { batch, createViewRoot } from "@foreign-views/core"
import { Text } from "@foreign-views/swiftui"

const label = new Text("Draft")
const root = createViewRoot(bytes => console.log(bytes.length))
root.render(label)
batch(() => {
  label.setText("Saved")
  label.set({ color: 0x197349 })
})
root.unmount()`),
  "core.createViewRoot": note(
    "Connect imperative views to a synchronous packet receiver. `render` mounts or replaces one top-level view. If a replacement fails, the old root keeps its callbacks and subscriptions. Call `unmount` to release the tree.",
    source("Preserve the previous root after rejection", "packages/appkit/tests/refresh.test.ts", 9),
    `import { createViewRoot } from "@foreign-views/core"
import { Text } from "@foreign-views/swiftui"

const packets: Uint8Array[] = []
const root = createViewRoot(bytes => packets.push(bytes.slice()))
root.render(new Text("Ready"))
console.log(packets[0].length)
root.unmount()`),
};

const inspector: Notes = {
  "core.listInspectors": note(
    "Discover local development apps that opted into inspection. The Bun client checks each private socket, skips unreachable entries and returns the responding apps in PID order.",
    source("Choose an app in Inspector", "apps/inspector/src/model.ts", 6),
    `import { listInspectors } from "@foreign-views/core/inspect/client"

for (const app of await listInspectors()) {
  console.log(app.pid, app.renderer, app.title ?? "Untitled")
}`),
  "core.request": note(
    "Send one typed query to a running development app from Bun. The command determines the result type. Handle rejection if the process exits, the query is invalid or an action is disabled.",
    test("Discover an app and query its tree", "inspect.test.ts", 95),
    `import { listInspectors, request } from "@foreign-views/core/inspect/client"

const [app] = await listInspectors()
if (app) {
  const page = await request(app.pid, { cmd: "tree", limit: 10 })
  console.log(page.total, page.nodes.map(row => row.kind))
}`),
  "core.inspect.Action": note(
    "A synthetic input command for an inspected node. Check `info.actions` and the row’s supported actions first. Dispatch requires a live, visible, enabled target. Controlled inputs can still decline the value.",
    test("Inspector actions and rejected targets", "inspect.test.ts", 144)),
  "core.Bounds": note(
    "A measured rectangle in points from the top left of the window’s content area. Bounds can be absent before layout or for a lazy row outside the viewport.",
    source("Pick a Pulse pad by its center point", "tools/check/apps/inspector.ts", 41)),
  "core.Bridge": note(
    "Cumulative counts and timings for accepted commits since inspection began. `recent` is a bounded list. Reducing its length leaves the totals unchanged.",
    test("Retain the latest 250 commits and full totals", "inspect.test.ts", 133)),
  "core.Change": note(
    "One command from an accepted packet. `keys` lists property names, including cleared fields. Child splices and method calls carry empty key lists. Values and command arguments stay out of the trace.",
    test("Read changed field names after packet reuse", "inspect.test.ts", 211)),
  "core.Commit": note(
    "A numbered, timestamped bridge update. `commands` counts the entire packet and `changes` describes up to the first 32 commands. The optional `batch` identifies input dispatched synchronously with the update.",
    source("Inspector commit list and command count", "apps/inspector/src/Activity.tsx", 114)),
  "core.Dashboard": note(
    "One `watch` response combines app status, bridge traffic, event processing and recent input. Request another snapshot to refresh it. Ignore stale replies after switching targets.",
    source("Refresh the selected inspector dashboard", "apps/inspector/src/App.tsx", 95)),
  "core.Detail": note(
    "A single node with sanitized props and optional bounds and JSX location. Buffer contents and most strings are withheld. Source locations and readable control labels each require explicit opt-in.",
    test("Inspect props while keeping text and buffers private", "inspect.test.ts", 97)),
  "core.EventLog": note(
    "`count` includes each input in a batch. `dispatchMs` adds the handling time once for each batch. Use `recent` for examples of the events that contributed to the totals.",
    test("Two events in one timed dispatch", "inspect.test.ts", 193)),
  "core.Explanation": note(
    "Connect a recent input batch to its synchronous commits and byte count. `truncated` flags missing history. Later timer and promise work falls outside this attribution.",
    test("Trace an evicted commit and a partial batch", "inspect.test.ts", 263)),
  "core.Info": note(
    "Identify an inspector by process ID and renderer. Check `labels`, `sources` and `actions` before offering those features. The window title is available only when labels are enabled.",
    test("Default read-only inspector metadata", "inspect.test.ts", 95)),
  "core.InputEvent": note(
    "An event summary identifies the node, event name and input source. Events from one batch repeat its duration and byte count. Group by `batch` before adding costs.",
    source("Inspector input history", "apps/inspector/src/Activity.tsx", 50)),
  "core.Lifetime": note(
    "Mount and unmount counts for a commit, with up to 32 examples of a new handle replacing an old one in the same child position. A keyed reorder keeps both handles alive.",
    source("Compare a reorder with an actual replacement", "tools/check/apps/inspector.ts", 117)),
  "core.Page": note(
    "A page of tree rows in committed layout order. `total` counts all matches across pages. Add `nodes.length` to the requested offset to continue with the same filter.",
    source("Page boundaries in the hierarchy viewer", "apps/inspector/src/Hierarchy.tsx", 97)),
  "core.Query": note(
    "Choose a command with `cmd`. For a tree search, filter by kind or look for a component name, node ID, allowed label or `@x,y` point. The result limit must be an integer from 1 to 250.",
    test("Filter by ID, label and page offset", "inspect.test.ts", 149)),
  "core.RequestError": note(
    "The inspector server uses this error for messages it can return to a client. The client re-exports the type only. Catch an ordinary `Error` when `request` rejects.",
    test("Handle rejected queries in the client", "inspect.test.ts", 110),
    `import type { RequestError } from "@foreign-views/core/inspect/client"

function failure(error: unknown): Pick<RequestError, "message"> {
  return {
    message: error instanceof Error ? error.message : "Inspector unavailable",
  }
}`),
  "core.Response": note(
    "Infer the result shape from a query’s literal `cmd`. Preserve the literal with `as const` when storing a query. A successful action returns an object with `ok` set to `true` after dispatch.",
    test("Inspect a typed node response and dispatch a press", "inspect.test.ts", 153),
    `import type { Response } from "@foreign-views/core/inspect/client"

const query = { cmd: "tree", limit: 10 } as const
type Result = Response<typeof query>
const ids = (page: Result) => page.nodes.map(row => row.id)`),
  "core.Row": note(
    "A compact hierarchy entry with the node’s depth, parent ID, child count and supported actions. Hidden and disabled states include ancestors. Request `node` by ID to see individual properties.",
    source("Build the Inspector hierarchy from row depths", "apps/inspector/src/Hierarchy.tsx", 10)),
  "core.Sample": note(
    "Time spent processing JavaScript events in the last 250 pump calls. `pumpMs` is the mean. Optional `fps` comes from a mounted Metal view and expires after three seconds.",
    test("Measure pump duration separately from Metal FPS", "inspect.test.ts", 193)),
  "core.maxRequest": note(
    "The inspector accepts one UTF-8 JSON line of up to 16 KiB, including the newline. The public client exposes the declaration through a type-only re-export and enforces the limit when sending.",
    test("Reject an oversized query", "inspect.test.ts", 116)),
  "core.maxResponse": note(
    "A reply can occupy up to 2 MiB, including its trailing newline. Reduce the requested limit to shrink a reply. This declaration is type-only on the public client path.",
    test("Read large replies across socket writes", "inspect.test.ts", 122)),
};

const rendering: Notes = {
  "core.RendererRoot": note(
    "A renderer connects its own view type to a `HostTree`. Keep the root alive across renders, dispatch ordered input batches through it and unmount it when the window closes.",
    test("Dispatch controlled input through both renderers", "inspect-renderers.test.ts", 27)),
  "core.bridgeStats": note(
    "Read a snapshot of cumulative commit counts, commands, bytes, encoding time and synchronous native submission time. `nodes` is the latest mounted count. Subtract two readings to measure work over an interval.",
    source("Relay samples bridge traffic over time", "apps/relay/src/App.tsx", 25),
    `import { batch, bridgeStats } from "@foreign-views/core"

function measureBindingEdit(edit: () => void) {
  const before = bridgeStats()
  batch(edit)
  const after = bridgeStats()
  return {
    commits: after.commits - before.commits,
    bytes: after.bytes - before.bytes,
  }
}`),
  "core.launch": note(
    "Start a standalone app once. In Bun the main thread runs AppKit and a worker evaluates the entry again, so keep side effects in the callback. Standalone JavaScriptCore calls it directly. For a Swift-owned panel use the renderer’s `embed` entry.",
    source("Pulse standalone entry", "apps/pulse/src/main.ts", 6),
    `import { launch } from "@foreign-views/core"
import { runApp } from "@foreign-views/react"
import { Text } from "@foreign-views/swiftui/react"
import { createElement } from "react"

launch(() => runApp(
  { title: "Inbox", width: 480, height: 300 },
  createElement(Text, { children: "No new messages" }),
))`),
  "core.nativeCapabilities": note(
    "Read the views and services linked into the running host. In a standalone app call this inside `launch` before selecting an optional control. Compare its definition and contract with `supportsNativeView` or `supportsNativeService`.",
    source("Check current and unavailable system controls", "tools/check/native/initializers.ts", 20),
    `import { nativeCapabilities, supportsNativeView } from "@foreign-views/core"
import { button } from "@foreign-views/appkit"

function canShowButton() {
  return supportsNativeView(button, nativeCapabilities())
}`),
  "core.openRuntime": note(
    "Connect a renderer factory to one standalone window inside `launch`. Use the returned `render` to supply content, `report` for application errors and `close` to end the window. The Bun runtime exits the app on close.",
    source("Connect a renderer in the Pulse benchmark", "benchmarks/pulse/record.ts", 13),
    `import { createViewRoot, launch, openRuntime } from "@foreign-views/core"
import { Text } from "@foreign-views/swiftui"

launch(() => {
  const options = { title: "Status", width: 360, height: 200 }
  const app = openRuntime(options, createViewRoot, "typescript")
  app.render(new Text("Connected"))
})`),
  "core.HostTree": note(
    "Stage renderer changes and submit a packet on `flush`. The internal root has ID 0. Adding a node makes it part of the pending layout. A successful initial submission registers the node in `mounted` and activates its bindings.",
    source("Retry a rejected mount with a fresh snapshot", "packages/react/tests/bindings.test.tsx", 166),
    `import { HostTree, Instance } from "@foreign-views/core"
import { Text } from "@foreign-views/core/tags"

const tree = new HostTree(bytes => console.log(bytes.length), console.error)
const label = new Instance(tree, Text, { children: "Ready" })
tree.root.add(label)
tree.flush()
console.log(label.isMounted()) // true
tree.root.remove(label)
tree.flush()`),
  "core.Instance": note(
    "One renderer node with a tree-local ID. `input` holds the supplied props and callbacks, `props` holds normalized fields and `sent` tracks the host’s values. Pass the complete next input to `update` and flush the tree to apply it.",
    test("Validate the next input before replacing a working node", "describe.test.ts", 61),
    `import { HostTree, Instance } from "@foreign-views/core"
import { Text } from "@foreign-views/core/tags"

const tree = new HostTree(() => {}, console.error)
const label = new Instance(tree, Text, { children: "Draft", size: 14 })
tree.installRoot(label)
label.update({ ...label.input, children: "Sent" })
tree.flush()
console.log(label.sent.text) // Sent`),
  "core.Input": note(
    "A native event targets a node ID in a single root. The event code determines how to interpret `number`, `second` and `text`. A synthetic event tells controlled inputs that the native value has yet to change.",
    test("Normalize inspector input and send the accepted value", "inspect-renderers.test.ts", 34)),
  "core.Submit": note(
    "Consume the borrowed bytes synchronously or copy them with `slice()` before retaining them. Throw synchronously to reject a packet so the tree can preserve the last accepted values.",
    test("Copy packets and simulate a rejected submission", "commands.test.tsx", 79),
    `import type { Submit } from "@foreign-views/core"

const history: Uint8Array[] = []
const submit: Submit = bytes => { history.push(bytes.slice()) }`),
  "core.CommitStats": note(
    "A successful packet’s size, command count, property count and timings. `nodes` excludes the internal root. `nativeMs` covers synchronous submission, with later layout and display outside this interval.",
    source("A single-field patch in a large tree", "packages/react/tests/renderer.test.tsx", 87)),
  "core.Packet": note(
    "Encode a native transaction into a reusable buffer. `patch` skips equal fields and `splice` describes a contiguous child edit. Call `finish` to write the header and copy the bytes before `reset` if you need to retain them.",
    test("Inspect creates, splices and patches across resets", "inspect.test.ts", 211),
    `import { Packet } from "@foreign-views/core"

const packet = new Packet()
packet.patch(7, { text: "Draft" }, { text: "Sent" })
const saved = packet.finish().slice()
packet.reset()
console.log(saved.byteLength)`),
};

const wire: Notes = {
  "core.EventID": note(
    "Maps event names to the numeric codes used by Swift and TypeScript. Dispatch through the target node’s renderer so a code such as `toggle` reaches the right control or disclosure handler.",
    test("Dispatch selection, expansion and collapse", "navigation.test.tsx", 50)),
  "core.Kind": note(
    "The set of valid host-tree node names. Use a tag constant for a built-in view. `root` identifies the tree’s internal parent and `native` identifies a component supplied by a native module.",
    source("Check the built-in kinds against the tag exports", "tools/tests/native-features.test.ts", 48)),
  "core.Props": note(
    "A low-level dictionary for renderer input and encoded fields. Conversion depends on the node kind. Use `ComponentProps` for compile-time checking of a specific control’s public values and callbacks.",
    test("Unsupported props and handler suggestions", "describe.test.ts", 61)),
  "core.fieldID": note(
    "Look up a field’s zero-based packet ID by its encoded name. Unknown names return `undefined`. A cleared field sets the high bit of its ID byte.",
    source("Verify the clear flags for color and opacity", "packages/react/tests/bindings.test.tsx", 132)),
  "core.fields": note(
    "Field names in wire order. Decode a property byte with `fields[byte & 127]`, then inspect the high bit to distinguish clearing the field from supplying a value.",
    test("Recover field names including a cleared property", "inspect.test.ts", 211)),
  "core.kinds": note(
    "Host kinds in packet order. Index zero is reserved for the existing root. Treat the order as part of the shared schema when reading packets.",
    source("Check release coverage of supported kinds", "tools/tests/native-features.test.ts", 48)),
  "core.schema": note(
    "Map a normalized host field to its binary encoding. The schema describes fields after conversion, so a public `Toggle.value` uses the `checked` boolean field.",
    test("Validate catalog fields against their encodings", "describe.test.ts", 12)),
  "core.version": note(
    "The packet header starts with this 32-bit fingerprint of the protocol, kinds, fields and event IDs. If the native host rejects the version, rebuild the host and TypeScript bundle from matching sources.",
    test("Read the version from a service packet", "services.test.ts", 22)),
};

const testing: Notes = {
  "core.event": note(
    "Build one input for `dispatch` using a mounted node and an event name. Strings populate `text` and booleans become 0 or 1. Use `second` for the count in a range event or the second coordinate of a drag.",
    source("Dispatch an edit and a submit in order", "packages/solid/tests/renderer.test.ts", 123),
    `import { createViewRoot } from "@foreign-views/core"
import { event, mountTestView } from "@foreign-views/core/testing"
import { Button } from "@foreign-views/swiftui"

let clicks = 0
const button = new Button({ label: "Add", onPress() { clicks++ } })
const app = mountTestView(createViewRoot, button)
try {
  const press = event(app.control("Add"), "press")
  app.dispatch([press, press])
  console.log(clicks) // 2
} finally { app.unmount() }`),
  "core.mountTestView": note(
    "Mount a renderer against an in-memory packet receiver. Inspect nodes, labels, commits, copied packets and reported errors without opening a window. An initial render failure unmounts automatically. Dispose a successful mount in `finally`.",
    test("Release a failed test root", "testing.test.tsx", 9),
    `import { createViewRoot } from "@foreign-views/core"
import { mountTestView } from "@foreign-views/core/testing"
import { Text } from "@foreign-views/swiftui"

const app = mountTestView(createViewRoot, new Text("Draft"))
try {
  console.log(app.labels(), app.commits[0].nodes)
} finally { app.unmount() }`),
  "core.snapshot": note(
    "Compare native trees in layout order. The snapshot keeps kind, submitted fields, sorted handler names and children while omitting renderer-specific IDs. It captures model state before screen rendering.",
    test("Compare the Library layout across three renderers", "navigation.test.tsx", 47),
    `import { createViewRoot } from "@foreign-views/core"
import { mountTestView, snapshot } from "@foreign-views/core/testing"
import { Text } from "@foreign-views/swiftui"

const app = mountTestView(createViewRoot, new Text("Albums"))
try {
  console.log(snapshot(app.tree.root))
} finally { app.unmount() }`),
};

const development: Notes = {
  "core.startHotSession": note(
    "Enable state transfer for one development worker and return a cleanup function. Starting a second live session throws. Production and compiled Bun apps return an inert cleanup function.",
    source("Keep the Siri draft across a development remount", "apps/siri/tests/App.test.tsx", 18),
    `import { hotSlot, startHotSession } from "@foreign-views/core"

const end = startHotSession()
try {
  console.log(hotSlot("demo", "draft", 1)?.id)
} finally { end() }`),
  "core.hotSlot": note(
    "Renderer authors can register a live state reader by renderer, nonempty key and positive integer version. `track` returns cleanup. Ambiguous keys skip restoration, and outside a development session the call returns `undefined`.",
    test("Distinguish duplicate keys and changed versions", "session.test.ts", 15),
    `import { hotSlot } from "@foreign-views/core"

function trackDraft(read: () => string) {
  const slot = hotSlot<string>("demo", "draft", 1)
  const initial = slot?.saved?.value ?? read()
  const release = slot?.track(read)
  return { initial, release }
}`),
  "core.withHotReload": note(
    "Read live state once before applying a replacement synchronously. The snapshot is available only during that call and is cleared even if application fails. Finish asynchronous compilation before entering the callback.",
    source("Restore Mail state across a replacement", "apps/mail/tests/App.test.tsx", 254),
    `import { hotSlot, startHotSession, withHotReload } from "@foreign-views/core"

const end = startHotSession()
try {
  const draft = () => hotSlot<string>("demo", "draft", 1)
  const release = draft()?.track(() => "Unsent")
  const saved = withHotReload(() => draft()?.saved?.value)
  release?.()
  console.log(saved)
} finally { end() }`),
  "core.readSource": note(
    "Read a UTF-8 source file in Bun and record its path in the supplied set. Pass the set from `watchSources` so the watcher can compare future saves against the exact contents used for compilation.",
    source("Track TSX, shader and HTML dependencies", "packages/solid/tests/compiler.test.ts", 56),
    `import { readSource } from "@foreign-views/core/watch"

const files = new Set<string>()
const text = await readSource(files, import.meta.path)
console.log(files.size, text.length)`),
  "core.watchSources": note(
    "Run an initial load in Bun, then reload when a tracked source changes. After a failure the watcher keeps the previous dependencies and watches the failed attempt too. Check `active()` after awaiting work and call the returned function to stop watching.",
    source("Recover from an invalid imported component", "tools/check/refresh/react.ts", 41),
    `import { readSource, watchSources } from "@foreign-views/core/watch"

const entry = import.meta.path
const stop = watchSources(entry, "preview", async (files, active) => {
  const text = await readSource(files, entry)
  if (active()) console.log(text.length)
}, console.error)
process.once("SIGINT", stop)`),
  "core.sourcePlugins": note(
    "Run these Babel plugins before JSX transforms to record one-based source locations on recognized React and Solid host tags. The list is empty in production, outside JSX or TSX files, or unless both `FOREIGN_VIEWS_INSPECT` and `FOREIGN_VIEWS_INSPECT_SOURCES` are enabled.",
    source("Verify that a Pulse pad points to its JSX opening tag", "tools/check/apps/inspector.ts", 35),
    `import { sourcePlugins } from "@foreign-views/core/source-plugin"

function inspectorOptions(filename: string) {
  return { filename, plugins: sourcePlugins(filename) }
}
console.log(inspectorOptions("apps/pulse/src/App.tsx"))`),
};

export const core: Notes = {
  ...tags, ...inputs, ...catalog, ...contracts, ...views,
  ...inspector, ...rendering, ...wire, ...testing, ...development,
};
