import { nativePackage } from "../../../../packages/core/src/native-paths"
import type { Notes } from "../notes"

const link = (title: string, source: string) => ({ title, source })
const test = (title: string, file: string) => link(title, "packages/core/tests/" + file)
const example = (code: string, note?: string) => [{ language: "ts" as const, code, ...(note && { note }) }]

const progress = `const progress = parseModule({
  module: "Loading",
  views: [{
    type: "Spinner", name: "loading.spinner@1", kind: "swiftui",
    initializer: { type: "ProgressView", arguments: [] }
  }]
})`

function generator(action: string, statement: string) {
  const names = action ? "parseModule, " + action : "parseModule"
  return example(`import { ${names} } from "@foreign-views/core/generator"

${progress}
${statement}`, "Run in a Bun build script. The generated control needs no handwritten Swift source.")
}

const panel = link("Swatchbook panel", "apps/swatchbook/src/panels/AppKit.ts#L6")
const reader = link("Folio reader commands", "apps/folio/src/App.ts#L73")
const search = link("Folio search and cancellation", "apps/folio/src/model.ts#L115")
const requirements = link("Folio window requirements", "apps/folio/src/App.ts#L9")
const indexService = link("Folio search service", "apps/folio/src/native/module.json#L4")
const presence = test("Contract and child compatibility", "capabilities.test.ts#L6")
const commandTests = test("Command argument checks", "commands.test.tsx#L17")
const slots = test("Slot order and ownership", "slots.test.tsx#L17")
const codec = test("Records in props, commands and events", "records.test.ts#L74")
const invalid = test("Invalid props, layout and events", "modules.test.tsx#L15")
const replies = test("Out-of-order replies", "services.test.ts#L44")
const timeouts = test("Cancellation, timeouts and shutdown", "services.test.ts#L77")
const modifiers = test("Modifier order and constants", "initializers.test.ts#L69")
const initializers = test("Generated SwiftUI expressions", "initializers.test.ts#L15")
const assignments = test("Control property assignments", "control-generator.test.ts#L17")
const collisions = test("Name and source checks", "generator.test.ts#L24")
const modifierOrder = link("Padding and background order", "packages/swiftui/tests/view.test.ts#L6")
const mixedViews = link("AppKit inside a SwiftUI stack", "packages/swiftui/tests/view.test.ts#L40")
const folio = "Use this example in apps/folio/src beside the generated bindings."
const ui = (names: string, code: string, note?: string) =>
  example(`import { ${names} } from "@foreign-views/swiftui"

${code}`, note)

export const native: Notes = {
  "core.AppKitControl": {
    summary: "Describes a generated AppKit control. Map each required scalar prop to one writable property, in assignment order. Set the range before the value.",
    details: ["A control supports one binding or one void action. Put visibility, sizing and disabled state in `layout`. Swift checks that the named members exist."],
    links: [link("Mixer slider and switch", "packages/core/tests/fixtures/controls/module.json#L5"), assignments],
  },
  "core.controlMember": {
    summary: "Checks a candidate AppKit property name against the generator’s spelling rules and reserved names. Use the Swift compiler to verify that the property is writable on the chosen control.",
    examples: example(`import { controlMember } from "@foreign-views/core/generator"

controlMember("doubleValue") // true
controlMember("target")      // false
controlMember("isEnabled")   // false`, "Use this check when filtering properties in a Bun build tool."),
    links: [link("AppKit property catalog", "tools/cli/appkit/properties.ts#L24"), test("Rejected assignments", "control-generator.test.ts#L43")],
  },

  "core.PanelOptions": {
    summary: "Lists native views and services a Swift-owned panel needs. Registration checks every entry in `requires` before the renderer creates its root.",
    links: [link("Swatchbook’s required AppKit controls", "apps/swatchbook/src/panels/model.ts#L3"), panel],
  },
  "core.PanelProps": {
    summary: "Gives an embedded component its latest Swift input and a typed `send` callback. Send JSON messages from interactions and let the host supply the next input.",
    links: [link("Swatchbook’s React panel", "apps/swatchbook/src/panels/React.tsx#L10"), link("Input and message types", "apps/swatchbook/src/panels/model.ts#L6")],
  },
  "core.registerPanel": {
    summary: "Connects one renderer root to a Swift-owned panel. The first input starts the driver. Later inputs call its `update` method while the mounted tree stays alive.",
    details: ["Return an optional `dispose` method to release subscriptions. The host stops accepting messages at teardown. Messages must serialize to JSON and all numbers must be finite."],
    examples: example(`import { registerPanel } from "@foreign-views/core/embedded"
import { createViewRoot, type View } from "@foreign-views/core"
import { NSButton, button } from "@foreign-views/appkit"

registerPanel<string, string, View>(
  createViewRoot,
  (title, send, render) => {
    const view = new NSButton({ title, onPress: () => send("save") })
    render(view)
    return { update(next) { view.set({ title: next }) } }
  },
  { requires: [button] }
)`, "Use as a panel entry for a Swift host that sends a title and receives a string. Register one root per script."),
    links: [panel, link("Swift input and retained button test", nativePackage + "/Tests/ForeignViewsEmbeddedTests/EmbeddedTests.swift#L85")],
  },

  "core.Extension": {
    summary: "Represents one parsed view declaration. The versioned name identifies the view across the bridge. The generated contract detects interface changes.",
    details: ["Choose `appkit` for a retained view, `controller` for a controller that owns its content, or `swiftui` for a SwiftUI body. Controllers cannot take children."],
    links: [link("Folio’s document controller", "apps/folio/src/native/module.json#L18"), test("Controller constraints", "generator.test.ts#L129")],
  },
  "core.LocalProduct": {
    summary: "Links a Swift package product to the module that requests it. Resolve `path` relative to the module directory and use the product name exported by its Package.swift file.",
    links: [link("Local products and target scope", "tools/tests/modules.test.ts#L36"), test("Local product validation", "generator.test.ts#L115")],
  },
  "core.NativeModule": {
    summary: "Holds the normalized contents of one module.json file. Declare at least one view or service. Handwritten views and services need Swift source filenames in the module directory.",
    links: [link("Folio’s combined view and service", "apps/folio/src/native/module.json#L2"), initializers],
  },
  "core.Service": {
    summary: "Pairs a parsed service interface with its Swift implementation type. The generated adapter calls a static Swift method with the declared name. Both sides share the contract.",
    links: [indexService, test("Service-only module generation", "generator.test.ts#L144")],
  },
  "core.checkNames": {
    summary: "Throws on duplicate module names, component or service IDs, and generated type names across the supplied modules. Module names are compared without regard to case.",
    examples: generator("checkNames", "checkNames([progress])"),
    links: [collisions, test("Record name collision", "records.test.ts#L52")],
  },
  "core.generateSwift": {
    summary: "Returns Swift source for one parsed module, including registration and the typed adapters its views and services need. Compile the result alongside that module’s Swift sources.",
    examples: generator("generateSwift", "const swift = generateSwift(progress)\nconsole.log(swift)"),
    links: [initializers, link("Regenerating both languages", "tools/tests/modules.test.ts#L97")],
  },
  "core.generateTypeScript": {
    summary: "Returns one TypeScript source string for the app’s modules. It includes typed view constructors, service clients and requirement lists. Conflicting generated names stop generation.",
    details: ["Every result exports `requiredViews`. Modules with services also produce `requiredServices` and the combined `requiredNative` list."],
    examples: generator("generateTypeScript", "const source = generateTypeScript([progress])\nconsole.log(source)"),
    links: [link("Folio’s generated bindings", "apps/folio/src/foreign-views.generated.ts#L4"), test("Paired contract generation", "generator.test.ts#L8")],
  },
  "core.header": {
    summary: "Marks the first line of generated bindings. The module tool checks this prefix before replacing an existing file, so keep handwritten code in a separate source file.",
    links: [link("Handwritten file protection", "tools/tests/modules.test.ts#L97"), link("Overwrite check", "tools/cli/modules.ts#L65")],
  },
  "core.parseModule": {
    summary: "Validates a decoded module.json object and returns a normalized module with interface fingerprints. It rejects unknown keys, invalid source names and incompatible view options before code generation.",
    details: ["Use app-specific versioned names. The generator reserves `appkit.` and `foreign.`. The build tool checks source files and local package paths on disk."],
    examples: generator("", "console.log(progress.views[0].contract)"),
    links: [initializers, collisions],
  },

  "core.InitializerArgument": {
    summary: "Supplies one SwiftUI initializer argument in declaration order. Use `_` for an unlabeled parameter and select exactly one prop value, binding, void action or named slot.",
    links: [link("Toggle binding and label slot", "packages/core/tests/fixtures/initializers/module.json#L11"), test("Argument validation", "initializers.test.ts#L51")],
  },
  "core.ModifierArgument": {
    summary: "Provides a modifier argument from a declared field, a Swift member such as `bordered`, or a string, boolean or numeric literal. Modifiers can reuse an unbound value such as a title.",
    links: [link("Button style and disabled state", "packages/core/tests/fixtures/initializers/module.json#L27"), test("Modifier inputs and escaping", "initializers.test.ts#L92")],
  },
  "core.SwiftInitializer": {
    summary: "Describes a SwiftUI constructor, its ordered arguments and optional modifiers. Each declared field must be used. Swift checks the overload and the generator can gate registration with `minimumMacOS`.",
    links: [link("DisclosureGroup declaration", "packages/core/tests/fixtures/initializers/module.json#L38"), initializers],
  },
  "core.SwiftModifier": {
    summary: "Adds one call to the SwiftUI modifier chain in manifest order. A chain can contain up to 16 modifiers with up to eight arguments each. Changing the order changes the contract.",
    links: [modifiers, test("Modifier limits", "initializers.test.ts#L112")],
  },

  "core.NativeCapability": {
    summary: "Describes one registration in the running host. Inspect the versioned name, kind, child support and optional contract when choosing an implementation at startup.",
    links: [presence, link("Checking availability in a window", "tools/check/native/initializers.ts#L20")],
  },
  "core.NativeCommand": {
    summary: "Derives the argument tuple for a native command. A void command takes just its name. A command with a payload takes one more argument of the declared type.",
    examples: example(`import type { NativeCommand } from "@foreign-views/core"
import type { summaryList } from "@foreign-views/appkit"

const focus: NativeCommand<typeof summaryList> = ["focus"]
const reveal: NativeCommand<typeof summaryList> = ["reveal", 42]`),
    links: [reader, commandTests],
  },
  "core.NativeDefinition": {
    summary: "Describes the props, events and optional capabilities of a native view. Preserve literal field names and types with `defineNativeView` so adapters can infer callbacks and command arguments.",
    links: [test("A meter with a binary payload", "modules.test.tsx#L10"), test("Bindings on two fields", "native-bindings.test.tsx#L9")],
  },
  "core.NativeEdit": {
    summary: "Identifies one native edit by revision. Check `isCurrent()` after awaiting work so an older result cannot overwrite a newer edit. Bound fields track their revisions independently.",
    details: ["An edit becomes stale after a newer native edit to the same field or when the view unmounts. An explicit reset also invalidates outstanding text edits."],
    links: [test("Independent field revisions", "native-bindings.test.tsx#L15"), link("Discarding late search results", "packages/appkit/tests/text.test.tsx#L50")],
  },
  "core.NativeHandle": {
    summary: "Exposes a mounted component’s ID and typed `command` method through a renderer ref. Read the current ref at the time of the action. A saved handle stops accepting commands after unmount.",
    links: [link("Mail’s list focus command", "apps/mail/src/controls.tsx#L40"), test("Ref lifetime and command order", "commands.test.tsx#L44")],
  },
  "core.NativeLayout": {
    summary: "Groups sizing, visibility, accessibility and interaction options in a native view’s `layout` prop. Dimensions are nonnegative points and opacity ranges from zero to one.",
    links: [link("Swatchbook’s button layout", "apps/swatchbook/src/panels/model.ts#L19"), invalid],
  },
  "core.NativeProps": {
    summary: "Derives a component’s input from its definition, including required values, optional event handlers and layout. Supply a child type when adapting a container for JSX.",
    details: ["Binary components accept a separate `Uint8Array` in `data`. Named slots require a value for every slot and exclude ordinary JSX children."],
    links: [test("Typed edit callbacks", "native-bindings.test.tsx#L19"), test("Slot type checks", "slots.test.tsx#L76")],
  },
  "core.NativeRecord": {
    summary: "Looks up a named record on a view or service definition. The derived TypeScript type preserves optional fields, nested records and readonly arrays.",
    examples: example(`import type { NativeRecord } from "@foreign-views/core"
import type { Reader } from "./foreign-views.generated"

type Destination = NativeRecord<typeof Reader, "Destination">
const firstPage = (book: string): Destination => ({ book, index: 0 })`, folio),
    links: [test("Point and route records", "records.test.ts#L6"), link("Folio’s page destination", "apps/folio/src/native/module.json#L21")],
  },
  "core.NativeRequirement": {
    summary: "Identifies a view or service that must match a registration in the current host. Pass the generated `requiredNative` list to `requires` when a window depends on both.",
    links: [requirements, test("Service compatibility at startup", "services.test.ts#L101")],
  },
  "core.NativeSlots": {
    summary: "Maps each declared slot name to the renderer’s child type. Plain TypeScript constructors receive this object separately from props. Every view needs its own parent.",
    links: [link("Scope’s heading and label", "apps/scope/src/App.ts#L79"), slots],
  },
  "core.TextEdit": {
    summary: "Names the `NativeEdit` passed to a revisioned AppKit text control’s `onChange` handler. Check it before applying an asynchronous result. Submitting the text keeps the current revision.",
    links: [link("Search, submit and reset", "packages/appkit/tests/text.test.tsx#L50")],
  },
  "core.defineNativeView": {
    summary: "Validates and freezes a versioned view description. Use the returned definition with a renderer adapter or `ModuleView`. The host must separately register a matching Swift implementation.",
    examples: example(`import { defineNativeView, type NativeProps } from "@foreign-views/core"

const meter = defineNativeView({
  name: "studio.meter@1",
  props: { value: "number", unit: "string?" },
  events: { onReset: "void" }
})
const options: NativeProps<typeof meter> = { value: 42, unit: "dB" }`, "This declaration can be tested without a window. For a linked app module, use the definition generated from module.json."),
    links: [invalid, test("One definition in React and Solid", "modules.test.tsx#L69")],
  },
  "core.dispatchModule": {
    summary: "Decodes a native event and invokes the current handler after checking its name and payload against the definition. Bound edits and text changes also need an accepted revision from the renderer.",
    examples: example(`import { dispatchModule } from "@foreign-views/core"
import { button } from "@foreign-views/appkit"

let presses = 0
const input = { definition: button, title: "Save", onPress() { presses++ } }
dispatchModule(input, JSON.stringify({ name: "onPress" }))
console.log(presses) // 1`, "Exercise a renderer’s event path without opening a window."),
    links: [codec, test("Reject invalid edits before advancing the revision", "native-bindings.test.tsx#L53")],
  },
  "core.encodeCommand": {
    summary: "Validates a command’s name, argument count and value, then returns the JSON payload for the bridge. The encoded payload is limited to 64 KiB of UTF-8.",
    examples: example(`import { encodeCommand } from "@foreign-views/core"
import { summaryList } from "@foreign-views/appkit"

const focus = encodeCommand(summaryList, "focus", [])
const reveal = encodeCommand(summaryList, "reveal", [42])`, "For renderer code. An app sends the command through its mounted view or ref."),
    links: [commandTests, reader],
  },
  "core.encodeModule": {
    summary: "Converts native component input to bridge props. It checks values and handlers, serializes the configuration separately from layout and preserves binary data as a byte array.",
    details: ["The configuration is limited to 4 MiB of UTF-8. The renderer supplies edit revisions when acknowledging native input."],
    examples: example(`import { encodeModule } from "@foreign-views/core"
import { label } from "@foreign-views/appkit"

const props = encodeModule({
  definition: label, text: "Ready", layout: { width: 96 }
})
console.log(props.nativeType, props.nativeConfig, props.width)`),
    links: [codec, test("Patching config without resending data", "modules.test.tsx#L69")],
  },
  "core.nativeLayout": {
    summary: "Checks native layout options and returns the fields ready for a bridge packet. It skips undefined values and leaves `bindProps` for the binding system. Unknown keys and invalid dimensions throw.",
    examples: example(`import { nativeLayout } from "@foreign-views/core"

const layout = nativeLayout({ minWidth: 120, opacity: 0.8, fill: true })`),
    links: [invalid, link("Layout on a native color well", "apps/scope/src/App.ts#L107")],
  },
  "core.nativeSlot": {
    summary: "Identifies the group that gives a named SwiftUI slot stable identity as its children change. Renderer adapters create these groups automatically without adding a layout container.",
    links: [test("Stable sibling identity", "slots.test.tsx#L43"), slots],
  },
  "core.orderedSlots": {
    summary: "Returns slot names and values in declaration order. It rejects unknown or missing keys, simultaneous unnamed children, and reuse of an object or function across slots.",
    examples: example(`import { defineNativeView, orderedSlots } from "@foreign-views/core"
import { Text } from "@foreign-views/swiftui"

const card = defineNativeView({
  name: "studio.card@1", props: {}, events: {},
  children: true, slots: ["heading", "detail"]
})
const pairs = orderedSlots<Text>(card, {
  detail: new Text("3 tracks"), heading: new Text("Mix")
})
console.log(pairs[0][0]) // heading`),
    links: [slots],
  },
  "core.requireNativeViews": {
    summary: "Checks all required views and services against the host’s capabilities. It throws on the first missing or incompatible registration, before a window or panel renders.",
    examples: example(`import { nativeCapabilities, requireNativeViews } from "@foreign-views/core"
import { requiredNative } from "./foreign-views.generated"

function checkHost() {
  requireNativeViews(requiredNative, nativeCapabilities())
}`, "Call inside Folio’s launch callback. Setting requires on the window performs this check automatically."),
    links: [requirements, presence, test("Missing AppKit control diagnostic", "capabilities.test.ts#L21")],
  },
  "core.supportsNativeService": {
    summary: "Returns true when a service registration has the same versioned name and contract. Check optional services before enabling a feature that calls Swift.",
    examples: example(`import { nativeCapabilities, supportsNativeService } from "@foreign-views/core"
import { FolioIndex } from "./foreign-views.generated"

const canSearch = () => supportsNativeService(FolioIndex, nativeCapabilities())`, "Call from Folio’s launch callback or within the running panel."),
    links: [test("Rejecting a mismatched service", "services.test.ts#L101"), indexService],
  },
  "core.supportsNativeView": {
    summary: "Checks the versioned name, child support and contract against the host’s view registrations. Use the boolean to choose a fallback when a control has a minimum macOS version.",
    examples: example(`import { nativeCapabilities, supportsNativeView } from "@foreign-views/core"
import { summaryList } from "@foreign-views/appkit"

const canShowList = () => supportsNativeView(summaryList, nativeCapabilities())`, "Read capabilities inside the launch callback or an embedded panel."),
    links: [presence, link("Optional controls in a live app", "tools/check/native/controls.ts#L20")],
  },

  "core.NativeService": {
    summary: "Converts declared service methods into a typed client. Each call returns a promise for its own reply, so requests may finish in any order. Methods with void input take only optional call settings.",
    links: [replies, search],
  },
  "core.NativeServiceDefinition": {
    summary: "Describes a versioned service, its interface fingerprint and up to 64 methods. Each method declares an input and output type. Use `void` on either side when no value crosses the bridge.",
    links: [indexService, test("Service descriptor with records", "services.test.ts#L8")],
  },
  "core.NativeServiceError": {
    summary: "Carries a machine-readable `code` and a message from the host or service. Common codes include `busy`, `timeout`, `closed` and `unavailable`. Aborting a call rejects with the signal’s reason.",
    examples: example(`import { NativeServiceError } from "@foreign-views/core"
import { FolioIndex } from "./foreign-views.generated"

async function search(book: string, text: string) {
  try {
    return await FolioIndex.search({ book, text }, { timeoutMs: 5000 })
  } catch (error) {
    if (error instanceof NativeServiceError && error.code === "timeout") {
      console.warn("Search timed out. Try a shorter query.")
    }
    throw error
  }
}`, folio),
    links: [timeouts, link("Service errors in a native host", "tools/check/native/modules.ts#L198")],
  },
  "core.ServiceOptions": {
    summary: "Limits a service call with an abort signal, an integer timeout from 1 to 2,147,483,647 milliseconds, or both. Cancellation rejects the promise, requests native cancellation and ignores late replies.",
    links: [search, timeouts],
  },
  "core.defineNativeService": {
    summary: "Validates a service description and returns a frozen client. Import the client before startup if needed, then make calls from a running window or panel. A host accepts up to 64 outstanding requests.",
    details: ["The contract must match the Swift registration and contain 32 lowercase hexadecimal digits. Generated bindings supply it automatically. The client validates both the request and the reply."],
    examples: example(`import { defineNativeService } from "@foreign-views/core"

function makeIndex(contract: string) {
  return defineNativeService({
    name: "library.index@1",
    contract,
    methods: { ready: { input: "void", output: "boolean" } }
  })
}`, "Pass the fingerprint from a matching Swift registration. In an app, import the generated service client directly."),
    links: [test("Building a service client", "services.test.ts#L8"), replies, search],
  },

  "swiftui.SwiftUIProps": {
    summary: "Maps public component names to their plain TypeScript prop types. Index by name to type a reusable options object. Stack constructors accept their children as a separate array.",
    examples: ui("Slider, type SwiftUIProps", `const volume: SwiftUIProps["Slider"] = {
  label: "Volume", value: 0.5,
  onChange(value) { slider.set({ value }) }
}
const slider = new Slider(volume)`),
    links: [link("Scope’s width slider", "apps/scope/src/App.ts#L88")],
  },
  "swiftui.SwiftView": {
    summary: "Base class for imperative SwiftUI views. Each style method returns a new outer view. Keep a reference to the inner control when you need to update its value later.",
    examples: ui("Text, type SwiftView", `function styledBadge<P extends object>(view: SwiftView<P>) {
  return view.padding(6).background(0x253e49, 8)
}
const count = new Text(0, { digits: true })
const badge = styledBadge(count)
count.setText(12)`, "Mount badge to include both style layers."),
    links: [link("Scope’s styled ratio", "apps/scope/src/App.ts#L30"), modifierOrder],
  },
  "swiftui.Modified": {
    summary: "Wraps a view in one styled layer. Only the wrapper receives the supplied style. The child keeps its own props and can still be updated through its original reference.",
    examples: ui("Modified, Text", `const title = new Text("Draft")
const dimmed = new Modified(title, { opacity: 0.6 })
dimmed.set({ opacity: 1 })`),
    links: [modifierOrder],
  },
  "swiftui.modify": {
    summary: "Wraps any view, including an AppKit control, in successive style layers. The first layer sits closest to the content. Passing no layers returns the original view.",
    examples: example(`import { NSButton } from "@foreign-views/appkit"
import { modify } from "@foreign-views/swiftui"

const save = new NSButton({ title: "Save" })
const padded = modify(save, { insetX: 12 }, { background: 0x253e49 })`),
    links: [mixedViews, modifierOrder],
  },
  "swiftui.Action": {
    summary: "Makes a horizontal group of child views one press target. Supply a label for accessibility and put the action in `onPress`. Padding belongs to the hit area.",
    examples: ui("Action, Symbol, Text", `const favorite = new Action([
  new Symbol({ icon: "star" }), new Text("Favorite")
], {
  label: "Mark as favorite", spacing: 6, insetX: 8,
  onPress() { favorite.set({ selected: true }) }
})`),
    links: [link("Folio’s page row", "apps/folio/src/App.ts#L28"), { title: "Action props", id: "api-components-action" }],
  },
  "swiftui.Button": {
    summary: "Creates a native push button. Set `label` even when an icon supplies the visible content. A shortcut follows the button’s visibility and disabled state.",
    examples: ui("Button, Text, VStack", `const status = new Text("Draft")
const save = new Button({
  label: "Save", shortcut: "cmd+s",
  onPress() { status.setText("Saved") }
})
const panel = new VStack([status, save])`),
    links: [link("Scope’s play and pause button", "apps/scope/src/App.ts#L61"), { title: "Button props", id: "api-components-button" }],
  },
  "swiftui.Divider": {
    summary: "Draws a horizontal rule by default. Set `vertical` for a one-point separator between columns. A divider in a window toolbar marks a split boundary.",
    examples: ui("Divider, HStack, Text", `const columns = new HStack([
  new Text("Pages"), new Divider({ vertical: true }), new Text("Preview")
], { height: 40 })`),
    links: [link("Folio’s sidebar boundary", "apps/folio/src/App.ts#L130"), { title: "Divider props", id: "api-components-divider" }],
  },
  "swiftui.FixedRows": {
    summary: "Displays a vertical list with a fixed row height of at least one point. Set `itemCount` to the full size. Passing `first` tells SwiftUI that the children cover only a slice of the data.",
    details: ["With `first` set, update the slice when `onRange` requests a new start and count. The requested range includes extra rows for scrolling. Omit `first` to keep all model nodes mounted."],
    examples: ui("FixedRows, Text", `const names = Array.from({ length: 1000 }, (_, i) => "Row " + (i + 1))
const page = (first: number, count: number) =>
  names.slice(first, first + count).map(name => new Text(name))

const list = new FixedRows(page(0, 64), {
  itemCount: names.length, first: 0, rowHeight: 28,
  onRange({ first, count }) {
    list.set({ first }).setChildren(page(first, count))
  }
})`, "These rows only display text. Keep editable state outside the slice so it survives scrolling."),
    links: [link("Native page calculations", nativePackage + "/Tests/ForeignViewsNativeTests/PacketTests.swift#L82"), link("Relay’s windowed catalog", "apps/relay/src/Catalog.tsx#L80"), { title: "FixedRows props", id: "api-components-fixed-rows" }],
  },
  "swiftui.HStack": {
    summary: "Places children in a row, in array order. Set `spacing` in points and use `alignY` for top, center or bottom alignment.",
    examples: ui("HStack, Spacer, Text", `const header = new HStack([
  new Text("Library"), new Spacer(), new Text("8 books")
], { spacing: 8, alignY: "center", fill: true })`),
    links: [link("Swatchbook’s panel header", "apps/swatchbook/src/panels/AppKit.ts#L11"), { title: "HStack props", id: "api-components-h-stack" }],
  },
  "swiftui.Image": {
    summary: "Decodes the first frame of a base64 image or a base64 image data URL. Keep the encoded source within 8 MiB. Invalid data displays a photo placeholder.",
    details: ["The default `fit` preserves the entire picture. Use `fill` to crop it to a frame. Supply `accessible` for meaningful images."],
    examples: ui("Image", `function preview(base64: string, page: number) {
  return new Image({
    source: base64, width: 90, height: 120, fit: "fit",
    accessible: "Preview of page " + page
  })
}`),
    links: [link("Folio’s page thumbnails", "apps/folio/src/App.ts#L43"), { title: "Image props", id: "api-components-image" }],
  },
  "swiftui.LinearGradient": {
    summary: "Paints RGB colors from leading to trailing. Set `vertical` to draw the gradient from top to bottom and give it a frame or a parent that provides space.",
    examples: ui("LinearGradient", `const strip = new LinearGradient({
  colors: [0xff8b24, 0xff4332, 0xef125b, 0x7c074a],
  height: 32, fill: true, radius: 8
})`),
    links: [link("Lumen’s gradient swatches", "apps/lumen/src/App.tsx#L41"), { title: "LinearGradient props", id: "api-components-linear-gradient" }],
  },
  "swiftui.Menu": {
    summary: "Builds a menu from buttons, dividers and nested menus. Give the menu a label and handle each choice on its button. A button with `selected` displays its check state.",
    details: ["For a secondary-click menu, place a menu with `variant` set to `context` inside an Action."],
    examples: ui("Button, Menu", `const sort = new Menu([
  new Button({ label: "Newest", onPress() { sort.set({ label: "Newest" }) } }),
  new Button({ label: "Oldest", onPress() { sort.set({ label: "Oldest" }) } })
], { label: "Sort" })`),
    links: [link("Tidepool’s station selector", "apps/tidepool/src/App.ts#L47"), { title: "Menu props", id: "api-components-menu" }],
  },
  "swiftui.MeshGradient": {
    summary: "Fills a rectangular grid with one RGB color per point. Supply at least two columns and two full rows. A coordinate can be a number or a wave that SwiftUI evaluates over time.",
    examples: ui("MeshGradient", `const sky = new MeshGradient({
  columns: 2,
  points: [[0, 0], [1, 0], [0, 1], [1, 1]],
  colors: [0x102348, 0x3c719c, 0x845882, 0xffb68b],
  width: 280, height: 140
})`),
    links: [test("Invalid mesh dimensions", "controls.test.ts#L4"), { title: "MeshGradient props", id: "api-components-mesh-gradient" }],
  },
  "swiftui.ScrollView": {
    summary: "Presents children in a vertical scrolling stack. Rows load lazily by default. Set `lazy` to false for a small list that should lay out all children at once.",
    details: ["Supply `scrollToEnd` for a bottom anchor and change the token to scroll back to the end."],
    examples: ui("ScrollView, Text", `const log = new ScrollView([new Text("Started")], {
  height: 180, align: "leading", scrollToEnd: 0
})
log.setChildren([...log.children, new Text("Ready")])
log.set({ scrollToEnd: 1 })`),
    links: [link("Folio’s thumbnail list", "apps/folio/src/App.ts#L107"), { title: "ScrollView props", id: "api-components-scroll-view" }],
  },
  "swiftui.Slider": {
    summary: "Edits a number between `min` and `max`, which default to zero and one. The range must increase and contain the value. Write accepted edits back with `set`.",
    examples: ui("Slider", `const gain = new Slider({
  label: "Gain", min: 0, max: 100, value: 50,
  onChange(value) { gain.set({ value: Math.round(value) }) }
})`),
    links: [link("Scope’s ribbon width", "apps/scope/src/App.ts#L88"), { title: "Slider props", id: "api-components-slider" }],
  },
  "swiftui.Spacer": {
    summary: "Absorbs unused space along the parent stack’s axis. Its minimum length is zero. Place it between the leading and trailing controls of a row.",
    examples: ui("HStack, Spacer, Text", `const footer = new HStack([
  new Text("Ready"), new Spacer(), new Text("12 pages")
], { fill: true })`),
    links: [link("Folio’s status bar", "apps/folio/src/App.ts#L128"), { title: "Spacer props", id: "api-components-spacer" }],
  },
  "swiftui.Symbol": {
    summary: "Displays an SF Symbol by system name. The default size is 13 points. Hide a decorative symbol from accessibility when nearby text already describes it.",
    examples: ui("HStack, Symbol, Text", `const saved = new HStack([
  new Symbol({ icon: "bookmark.fill", symbolSize: 14, accessibilityHidden: true }),
  new Text("Saved")
], { spacing: 6 })`),
    links: [link("Swatchbook’s color indicator", "apps/swatchbook/src/panels/AppKit.ts#L7"), { title: "Symbol props", id: "api-components-symbol" }],
  },
  "swiftui.Text": {
    summary: "Displays a string or number supplied as the first argument. Pass style as the second argument and update the mounted label in place with `setText`.",
    examples: ui("Text", `const pages = new Text(1, { digits: true, weight: "medium" })
pages.setText(2)`),
    links: [mixedViews, { title: "Text props", id: "api-components-text" }],
  },
  "swiftui.TextField": {
    summary: "Edits a controlled string. Write the accepted value back in `onChange`. A single-line field clears focus and calls `onSubmit` on Return. Multiline mode uses a text editor.",
    details: ["Change `focusToken` to a new positive number to request focus again. Setting it to zero releases focus."],
    examples: ui("TextField", `const query = new TextField({
  label: "Find a book", value: "", variant: "rounded",
  onChange(value) { query.set({ value }) },
  onSubmit() { console.log(query.props.value) }
})`),
    links: [link("Relay’s search and submit handlers", "apps/relay/src/Catalog.tsx#L64"), { title: "TextField props", id: "api-components-text-field" }],
  },
  "swiftui.Toggle": {
    summary: "Shows a labeled switch for a boolean value. The callback receives the proposed state. Call `set` with the accepted value to keep the control and model in sync.",
    examples: ui("Toggle", `const grid = new Toggle({
  label: "Show grid", value: true,
  onChange(value) { grid.set({ value }) }
})`),
    links: [link("Scope’s grid switch", "apps/scope/src/App.ts#L102"), { title: "Toggle props", id: "api-components-toggle" }],
  },
  "swiftui.VStack": {
    summary: "Stacks views from top to bottom. Set `align` for horizontal alignment and `spacing` for the gap in points. The child array can mix SwiftUI and AppKit controls.",
    examples: ui("Text, VStack", `const details = new VStack([
  new Text("Library", { weight: "semibold" }),
  new Text("8 books", { secondary: true })
], { align: "leading", spacing: 4 })`),
    links: [mixedViews, link("Scope’s inspector controls", "apps/scope/src/App.ts#L116"), { title: "VStack props", id: "api-components-v-stack" }],
  },
  "swiftui.WebView": {
    summary: "Displays trusted inline HTML in a local WebKit view. Scripts are disabled by default. Set `interactive` to enable inline scripts and string messages from the main frame.",
    details: ["Changing `html` or `interactive` reloads the page. Update `payload` to deliver a changed string through the page’s `foreignViews` event. Incoming messages are limited to 64 KiB of UTF-8."],
    examples: ui("WebView", `const summary = new WebView({
  html: "<h2>Listening history</h2><p>12 tracks this week</p>",
  height: 120, fill: true
})`),
    links: [link("Waveform’s inline chart", "apps/waveform/src/App.tsx#L47"), link("Relay’s interactive telemetry", "apps/relay/src/Telemetry.tsx#L49"), { title: "WebView props", id: "api-components-web-view" }],
  },
  "swiftui.ZStack": {
    summary: "Overlays children in array order with the last view in front. Use `align` and `alignY` to place the layers horizontally and vertically within the stack.",
    examples: ui("LinearGradient, Text, ZStack", `const cover = new ZStack([
  new LinearGradient({ colors: [0x183356, 0x336688] }),
  new Text("Ocean", { color: 0xffffff, insetX: 12 })
], { align: "leading", width: 220, height: 80 })`),
    links: [link("Lumen’s layered gradient", "apps/lumen/src/App.tsx#L40"), { title: "ZStack props", id: "api-components-z-stack" }],
  },

  "metal.MetalView": {
    summary: "Hosts a Metal drawing surface inside AppKit or SwiftUI. Supply Metal source with an `fvFragment` function. The native host drives frames and pointer tracking.",
    details: ["Use `pause()`, `play()` and `reset()` to control the animation clock. `center()` restores the initial orbit angles. Call `savePNG()` after mounting to request a save sheet.", "For native orbit controls, reserve two adjacent uniform slots within the first 16 floats. Pass the first index as `orbitOffset`."],
    examples: example(`import { MetalView } from "@foreign-views/metal"

const surface = new MetalView({
  width: 320, height: 180,
  shader: "fragment float4 fvFragment(FVVertex v [[stage_in]]) { return float4(v.uv, 0.1, 1.0); }",
  onError(message) { if (message) console.error(message) }
})`, "Mount surface in a window or panel. The host supplies FVVertex and the full-screen vertex shader."),
    links: [link("Scope’s orbit and capture controls", "apps/scope/src/App.ts#L36"), link("Stable Metal handles and buffers", "packages/metal/tests/view.test.ts#L7"), link("Drawing in both native hosts", "tools/check/native/host.ts#L15"), { title: "MetalView props", id: "api-components-metal-view" }],
  },
}
