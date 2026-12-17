import { controls } from "./appkit-content";
import { notes as componentNotes } from "./component-notes";
import { fields, styleFields } from "./component-fields";
import { inspector } from "./ts-inspector";
import type { Binding } from "./ts-source";

type Descriptions = Record<string, string>;
const renderer = {
  tree: "Inspect nodes or observe accepted commits on this rendering root.",
  render: "Mount the supplied content or reconcile it with the current tree.",
  dispatch: "Deliver an ordered batch of inputs to mounted targets on this root.",
  unmount: "Remove the mounted content and release its subscriptions and handlers.",
};
const definition = {
  name: "Versioned identifier used to match this view with its native registration.",
  props: "Field names and serialized value types. A trailing `?` makes a declaration optional.",
  events: "Callback names and their payload types. `void` events carry no value.",
  records: "Named field groups used by props, callbacks or commands.",
  binary: "Permit a separate `Uint8Array` data payload alongside the serialized configuration.",
  children: "Allow a retained view to host child views.",
  textInput: "Track native text revisions so a delayed change cannot overwrite a newer edit.",
  commands: "One-shot operations and their argument types. Invoke them on a mounted handle.",
};
const component = Object.fromEntries(Object.entries(componentNotes).map(([name, note]) => [name, note.summary]));
const nativeId = "Positive native handle allocated for this mount. A later mount receives a fresh ID.";
const targetHere = "Route a command to the mounted native object. Its definition determines the argument tuple.";
const modules = {
  minimumMacOS: "Gate registration on this macOS version, written as a major and minor version string.",
  type: "Swift type name used by the generated bindings.",
};
const summary: Record<string, Descriptions> = {
  ...inspector,
  ...controls.NSTableView.records,
  ...controls.PagedTableView.records,
  ...controls.SummaryListView.records,
  StackOptions: controls.NSStackView.fields,
  TableOptions: controls.NSTableView.fields,
  SummaryListProps: controls.SummaryListView.fields,
  Style: styleFields,
  WebProps: fields.WebView,
  MetalProps: fields.MetalView,
  ComponentProps: component,
  NSWindow: {
    contentView: "Assign a root to render it in this window. Reading before the first assignment returns `undefined`.",
    close: "Unmount the renderer, release the window and end the standalone runtime.",
  },
  EmbeddedView: {
    view: "The retained root attached to this Swift-owned panel.",
    update: "Apply a replacement input value from Swift to the existing view.",
    dispose: "Release work owned by this panel when Swift removes it.",
  },
  createAppKitReload: {
    reload: "Rebuild and attempt to mount the edited module. A failed replacement leaves the previous owner active.",
    stop: "Ignore later compilation results and dispose the active owner.",
  },
  createHotState: { value: "Store cloneable state here so the next successful refresh can restore it by key." },
  mountTestView: {
    nodes: "List mounted instances, optionally restricted to a native tag.",
    labels: "Read text-node values from the test tree.",
    control: "Find the first node with the requested label. A missing label throws.",
    send: "Dispatch one event to a label or instance. An instance from another test root is rejected.",
    commits: "Inspect commit statistics in submission order.",
    packets: "Read copies of the submitted bytes. Later encoder reuse leaves these copies intact.",
    errors: "Collect failures reported by the renderer after mounting.",
  },
  RendererRoot: renderer,
  createRoot: renderer,
  openRuntime: {
    render: "Submit replacement content to this window’s existing renderer.",
    report: "Send an error to the window. Pass an empty message to clear the diagnostic.",
    close: "Stop scheduling work, tear down the tree and services, and close the standalone window.",
  },
  View: {
    kind: "Native host tag fixed at construction. A module-backed view uses `native`.",
    handle: "Read the current node ID. An unattached or released view returns `undefined`.",
    props: "Read the current local properties. Supply a patch to `set` to change them.",
    children: "Read the ordered child views currently owned by this parent.",
    set: "Merge a shallow patch and schedule a commit when attached. Returns the same view.",
    setChildren: "Replace or reorder children. Detach a child from its previous parent first. Duplicate entries and cycles are rejected.",
    createRoot: "Connect a retained view tree to a packet sink and an optional error reporter.",
  },
  ModuleView: { command: targetHere },
  SlottedView: { setSlot: "Replace just the named slot with an unattached child. The other groups retain their identities." },
  SwiftView: {
    modifier: "Wrap this view in a new styling layer. Later modifiers apply outside earlier layers.",
    padding: "Inset all four edges by the same number of points in a new layer.",
    background: "Place a 24-bit RGB fill behind the current layer, optionally rounding the corners.",
    opacity: "Apply alpha to the entire wrapped subtree, from zero to one.",
    glass: "Add a Liquid Glass layer. Pass a corner radius in points or use the default capsule.",
  },
  Text: { setText: "Replace the displayed string or number and return the same view." },
  MetalView: {
    center: "Reset pointer and orbit state while preserving animation time.",
    pause: "Suspend the continuous native animation loop.",
    play: "Resume animation using the existing clock.",
    reset: "Restart the animation clock, frame number, pointer and orbit state.",
    savePNG: "Advance the capture token to request a PNG save sheet on the mounted surface.",
  },
  NativeDefinition: definition,
  NativeCapability: {
    name: "Versioned identifier published by the linked native host.",
    kind: "Identifies an AppKit view, view controller, SwiftUI view or service.",
    children: "Whether the linked native registration accepts child views.",
    contract: "Generated binding fingerprint. It must match the definition used by the script.",
  },
  NativeProps: {
    layout: "Apply supported sizing, interaction and accessibility options at the native host boundary.",
    menuBar: "Supply application menus only on a standalone window’s root view.",
    children: "Pass JSX children when the definition enables children. A definition with named slots takes `slots` instead.",
    slots: "Supply one JSX child for every declared slot name. Imperative views use the separate `SlottedView` constructor.",
    data: "Attach a byte buffer when the definition enables binary payloads. The buffer travels separately from the serialized props.",
  },
  NativeEdit: { revision: "Edit sequence for this input or bound field. Check `isCurrent()` after asynchronous work." },
  NativeHandle: { id: nativeId, command: targetHere },
  NativeServiceDefinition: {
    name: "Versioned identifier used to dispatch calls to the registered Swift service.",
    contract: "Generated 32-character hexadecimal fingerprint shared with the native registration.",
    methods: "Map method names to input and output payload types. Use `void` for an empty payload.",
    records: "Named record types used in method arguments and replies.",
  },
  NativeServiceError: {
    code: "Machine-readable failure code. Inspect it separately from the human-readable error message.",
    name: "Stable name for this error class when reporting a service failure.",
  },
  ServiceOptions: {
    signal: "Cancel a pending call through its abort controller. An already aborted signal prevents submission.",
    timeoutMs: "Deadline in milliseconds. Accepts integers from 1 to 2,147,483,647.",
  },
  Signal: { set: "Notify current subscribers synchronously when the new value differs under `Object.is`." },
  Binding: {
    get: "Read a snapshot of the current value.",
    subscribe: "Register a change listener. Call the returned function to remove it.",
    map: "Project the current snapshot lazily, reusing the previous result while the input is unchanged.",
  },
  StyleBindings: {
    disabled: "Bind enabled state directly. Omit the static `disabled` prop while this binding owns it.",
    opacity: "Supply an alpha value between zero and one and omit the static opacity prop.",
  },
  ControlBindings: { selected: "Keep a button or action’s selected state in sync with a boolean source." },
  BoundText: {
    text: "String or number rendered by the bound label.",
    color: "Optional foreground color provided by the binding. Omit a separate color prop.",
    opacity: "Optional alpha in the range zero to one. Only one binding or prop can supply it.",
  },
  Wave: {
    base: "Coordinate when the sinusoidal displacement is zero.",
    amplitude: "Scale of the sine term added to the base coordinate.",
    frequency: "Multiplier applied to elapsed seconds before evaluating the sine.",
    phase: "Initial phase in radians. Omit it to start at zero.",
  },
  WindowOptions: {
    title: "Window title displayed by macOS.",
    width: "Initial window width in points.",
    height: "Initial window height in points.",
    minWidth: "Lower bound on the user-resizable width in points.",
    minHeight: "Lower bound on the user-resizable height in points.",
    background: "RGB color used behind the window content.",
    appearance: "Override system appearance for this window. Omit it to follow the system.",
    trafficLights: "Choose `inset` to move the window controls inward.",
    host: "Select which native toolkit hosts the root. The plain TypeScript window defaults to AppKit.",
  },
  AppCommand: {
    id: "Choose a unique, stable identifier beginning with a letter, up to 96 characters.",
    title: "Nonempty menu item label of at most 160 characters.",
    shortcut: "Command is implicit. Combine one lowercase key with optional `shift+`, `option+` or `control+` modifiers.",
    checked: "Display a checkmark beside this item.",
    disabled: "Disable activation and leave the command out of the active handler map.",
    onPress: "Run the current callback when macOS invokes this enabled command.",
  },
  AppMenu: {
    title: "Name this menu. Top-level names must be unique and cannot replace Edit or Window.",
    items: "List commands, nested menus and separators in display order. The whole bar can contain up to 256 items.",
  },
  Clock: { after: "Run the callback once after the delay in milliseconds. The return value cancels it." },
  TestClock: {
    pending: "Count of scheduled tasks, including active intervals.",
    advanceBy: "Move forward by the supplied milliseconds and run callbacks due along the way.",
    advanceTo: "Run scheduled callbacks through the target time. Going backward or advancing from a callback throws.",
  },
  PanelOptions: { requires: "Check the panel’s required views and services against the containing Swift app before connecting." },
  PanelProps: {
    input: "Latest decoded state sent by Swift to this panel.",
    send: "Post one typed message to the Swift owner. JSON encoding must succeed.",
  },
  hotSlot: {
    id: "Key derived from the renderer, application key and version.",
    saved: "Snapshot available while a unique slot is being restored during a synchronous refresh.",
    track: "Register a reader for the mounted owner. Run the returned cleanup when the owner is disposed.",
  },
  ListProps: {
    data: "Rows in display order. Use stable keys when replacing or reordering this array.",
    rowHeight: "Fixed height of each row in points. Supply a finite value of at least one.",
    keyOf: "Return a unique, stable key for each row to retain identity across moves.",
    children: "Render one React row from its item and current index.",
    indicator: "Control whether the native scroll indicator is visible.",
    windowed: "Defaults to `true`. Disable windowing to mount the full dataset, including offscreen rows.",
  },
  SolidApp: {
    default: "The component invoked by the Solid runner inside its native rendering root.",
    windowOptions: "Options used to open the development window.",
  },
  compileSolid: {
    app: "Evaluated module exports, typed by the caller’s generic argument.",
    files: "Paths read by the compiler. Reuse this set when watching a development entry.",
  },
  JSX: {
    Element: "A native child value. The runtime falls back to its native child union when DOM types are unavailable.",
    ElementChildrenAttribute: "Tells TypeScript to assign nested JSX content to the `children` property.",
    IntrinsicElements: "No lowercase host tags are declared. Import the capitalized native components.",
  },
  Description: {
    name: "Public component name accepted by `describeComponent`.",
    toolkit: "Owning package. Append `/react` or `/solid` to the package name for its JSX bindings.",
    kind: "Native tag sent to the host for this component.",
    props: "Property types, required flags and their serialized fields, including shared style properties.",
    handlers: "Callback signatures paired with native event names and any required wire fields.",
    example: "JSX usage example shared by the command-line lookup and the renderer tests.",
    notes: "Additional constraints such as placement, controlled state and binding exclusivity.",
  },
  Property: {
    type: "TypeScript spelling of the value after removing optional nullish alternatives.",
    required: "Whether the declaration requires this property. Check component notes for mutually exclusive choices.",
    doc: "Source documentation when the property declaration has a comment.",
    choices: "Allowed string literals for a union consisting entirely of string choices.",
  },
  AppKitControl: {
    ...modules,
    properties: "Checked setter mappings from TypeScript values to native properties.",
    action: "Optional event to dispatch through the generated target-action adapter.",
  },
  Extension: {
    ...modules,
    kind: "Select an AppKit view, an NSViewController or a SwiftUI implementation.",
    initializer: "Describe the SwiftUI call the generator should use to construct this view.",
    control: "Checked AppKit control declaration for a generated native adapter.",
    adapters: "Map required scalar props to native value adapter type names.",
  },
  InitializerArgument: {
    label: "Swift argument label. Use `_` for an unlabeled argument.",
    value: "Name a scalar prop to pass through to the Swift call.",
    binding: "Name a two-way SwiftUI binding declared on the view.",
    action: "Supply a callback with no payload.",
    slot: "Use a named content group as a SwiftUI view builder.",
  },
  ModifierArgument: {
    member: "Swift member name for an inferred value such as a style case.",
    literal: "A literal boolean, finite number in the safe range or well-formed string.",
  },
  SwiftModifier: {
    name: "Swift modifier method applied to the preceding view.",
    arguments: "Arguments in call order. Each modifier accepts up to eight.",
  },
  SwiftInitializer: {
    ...modules, arguments: "Arguments in Swift call order, with one source per argument.",
    modifiers: "Up to 16 modifiers applied in declaration order after initialization.",
  },
  LocalProduct: {
    path: "Relative path from the module directory to a trusted local Swift package.",
    product: "Name of a library product exposed by that package.",
  },
  NativeModule: {
    module: "Unique Swift target identifier for this generated module.",
    sources: "Explicit Swift filenames relative to the module directory.",
    views: "Validated native view declarations including computed contracts.",
    services: "Optional typed services with their generated method contracts.",
    packages: "Local Swift package products linked into this module.",
  },
  Service: modules,
};

const coreMembers: Record<string, Descriptions> = {
  HostTree: {
    nextId: "Next node ID to allocate. The tree reserves zero for its synthetic root.",
    root: "Synthetic parent for top-level content. It remains mounted across replacements.",
    mounted: "Look up live nodes by numeric ID, including the root at zero.",
    changed: "Instances awaiting a property comparison with the last accepted host values.",
    structural: "Parents whose child order needs reconciliation at the next commit.",
    detached: "Subtrees queued for removal unless they reattach before the next commit.",
    submit: "Consume the borrowed packet synchronously. Copy the bytes before retaining them.",
    traceLifetime: "Record mounts, removals and replacements for the Inspector’s commit history.",
    enqueueCommand: "Queue a single-use operation for an attached native instance in this tree. A failed submission discards it.",
    flush: "Submit pending work immediately. An idle tree sends nothing.",
  },
  Instance: {
    id: "Numeric identity within this tree. The synthetic root uses zero.",
    parent: "Immediate parent. Empty for a root or a detached node.",
    children: "Children in current layout order, including changes awaiting a flush.",
    sentChildren: "Child IDs in the order most recently accepted by the native host.",
    sent: "Baseline for the next property comparison, including edits that already occurred natively.",
    props: "Converted native fields staged for the next commit.",
    readers: "Sources that supply bound text and control properties at commit time.",
    hidden: "Renderer visibility override preserved when replacing the input props.",
    accept: "Promote staged fields and menu handlers after a successful submission.",
    tree: "Tree that owns the node and allocates its handle.",
    kind: "Immutable native tag selected when the instance is created.",
    input: "Original renderer props, including handlers kept on the script side.",
    update: "Validate replacement props and mark the node for a patch. Changing the module type requires a remount.",
    add: "Append a child or place it before a sibling. Reordering keeps identity. Cross-tree attachment throws.",
    remove: "Detach a direct child and mark the parent for reconciliation.",
    isMounted: "Check that the ID still resolves to this instance and the parent chain reaches the live root.",
    command: targetHere,
    dispatch: "Route one native input to the current handler and account for native edits before diffing.",
  },
  Packet: {
    commands: "Count of operations encoded since the last reset.",
    properties: "Count of field writes and clears in the pending packet.",
    reset: "Reuse the backing buffer and clear the counters. Previous borrowed slices may be overwritten.",
    create: "Encode a new node’s kind, properties and ordered child IDs.",
    patch: "Write changed properties and clear removed ones. Identical values produce no command.",
    invoke: "Append a one-shot command with an encoded payload for a native handle.",
    service: "Start a service request in its own packet. Omit the request to cancel that ID.",
    splice: "Encode one contiguous edit after dropping the matching prefix and suffix.",
    finish: "Write the protocol version and command count, then return a borrowed byte range valid until reset.",
  },
  Input: {
    id: "Target node in this tree, or the request ID for a service reply.",
    event: "Numeric event code from `EventID`.",
    number: "Primary numeric payload, such as a slider value or the first row of a visible range.",
    second: "Secondary payload, such as row count, vertical coordinate or edit revision.",
    text: "String payload, including serialized module events and WebView messages.",
  },
  EventID: {
    press: "Activate the current `onPress` handler.",
    submit: "Signal a field submission through `onSubmit`.",
    text: "Pass the edited field string to `onChange`.",
    toggle: "Report a switch value, sidebar collapse or outline disclosure according to the target kind.",
    slider: "Deliver the new numeric slider value.",
    message: "Forward a string from interactive web content.",
    drag: "Send a pointer position and deltas from the preceding position.",
    capture: "Return the filename of a saved Metal image.",
    error: "Pass a native failure message to `onError`.",
    stats: "Report frame rate and elapsed animation seconds.",
    range: "Deliver the first index and count of the requested row range.",
    dragStart: "Initialize pointer tracking with zero movement deltas.",
    dragEnd: "Clear pointer history and deliver the release coordinates.",
    native: "Route a typed module event to its declared handler.",
    menuCommand: "Match an application command against the currently accepted menu generation.",
    serviceReply: "Resolve or reject a pending native service call before dispatching view input.",
  },
};

const encoding: Descriptions = {
  scalar: "A finite 64-bit value converted to `CGFloat` by Swift.",
  double: "A finite 64-bit floating-point value.",
  bool: "One byte encoding a boolean value.",
  int: "A signed 32-bit integer in little-endian byte order.",
  glass: "A numeric corner radius, with −1 reserved for the capsule shape.",
  string: "UTF-8 text preceded by its byte length.",
  floats: "A length followed by finite 32-bit floating-point values.",
  colors: "An array of 24-bit RGB values, each stored in a 32-bit word.",
  bytes: "A byte count followed by the raw bytes of a `Uint8Array`.",
};

const constructors: Descriptions = {
  HostTree: "Supply a synchronous packet sink and an error reporter. The new tree starts with a single synthetic root.",
  Instance: "Allocate a node in the supplied tree and validate its initial input. Attach it to a parent before committing.",
  Packet: "Allocate a reusable encoder. Start each batch with `reset()` before writing commands.",
  View: "Copy the initial properties and adopt the supplied children. Native attachment happens when the root renders.",
  SwiftView: "Choose a host kind and initial properties. Use a concrete SwiftUI constructor for a typed control.",
  ModuleView: "Pair a compiled native definition with its typed props and any permitted child views.",
  SlottedView: "Supply one unattached view per named slot. The definition determines group order.",
  Modified: "Wrap a single view in a new layer. Its style applies outside the child’s existing modifiers.",
  Text: "Pass the displayed string or number first and supply appearance options separately.",
  MetalView: "Supply a shader and initial drawing options. The display loop belongs to the native view.",
  NSWindow: "Create one window on the worker inside `launch`. The default root host here is AppKit.",
  NativeServiceError: "Keep a stable code for programmatic handling together with a message for diagnostics.",
  RequestError: "Construct an Inspector request failure with the standard JavaScript error options.",
  PagedRows: "Configure one table’s columns, total and page reader. The default page holds 256 rows.",
};

function description(item: Binding, key: string, parent: string | undefined, signature: string): string | undefined {
  const name = item.name;
  const group = parent ?? name;
  if (key === "constructor") {
    if (Object.hasOwn(constructors, name)) return constructors[name];
    if (Object.hasOwn(controls,name)) return controls[name].summary;
    if (signature.includes("children: readonly View[]"))
      return "Pass the children in display order as the first argument. Each view must be unattached.";
    return component[name];
  }
  if (key === "command" && signature.includes("...args: never"))
    return "This view inherits the command method but declares no callable native commands.";
  if (name === "schema") return encoding[signature.split('"')[1]];
  if (name === "kindsByName") return component[key];
  if (name === "PagedRows") return controls.PagedTableView.helpers?.["PagedRows." + key];
  if (group === "ListProps" && key === "children" && item.endpoint.renderer === "solid")
    return "Use the item and index accessors inside reactive expressions to follow the same keyed row.";
  if (group === "View" && key === "setChildren" && controls[name] &&
      !["NSStackView", "NSSplitView"].includes(name))
    return "This native control accepts no child views. Place it inside a container to compose it with siblings.";
  if (group === "View" && key === "setChildren" && name === "SlottedView")
    return "Use `setSlot` to change a single group while preserving the slot names and order.";
  const control = controls[group];
  const record = summary[name]?.[key] ?? summary[group]?.[key] ?? coreMembers[group]?.[key];
  if (record) return record;
  if (control) return control.methods?.[key] ?? control.fields[key];
  if (item.endpoint.name === "appkit" || name === "nativeSlot") return (definition as Descriptions)[key];
}

export function memberSummary(item: Binding, key: string, parent: string | undefined, signature: string): string {
  const result = description(item, key, parent, signature);
  if (!result || typeof result !== "string") throw Error("Missing member description for " + item.id + "--" + key);
  return result;
}
