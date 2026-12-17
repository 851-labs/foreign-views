import { nativePackage } from "../../../packages/core/src/native-paths";

interface SwiftNotes {
  summary: string;
  declaration: string;
  terms: string[];
  related: string[];
  consumer: { title: string; source: string };
  // Use Swift argument labels. A protocol default has the suffix " default".
  members: Record<string, string>;
}

const test = (name: string, title: string, line?: number) => ({
  title, source: nativePackage + "/Tests/ForeignViewsNativeTests/" + name + "Tests.swift" + (line ? "#L" + line : ""),
});
const studio = (file: string, title: string) => ({ title, source: "apps/swatchbook/src/" + file + ".swift" });

export const swiftNotes: Record<string, SwiftNotes> = {
  ForeignProgram: {
    summary: "Describe a local JavaScript panel by the input Swift sends and the messages it receives.",
    declaration: "Create the program once for a given script URL. A `ForeignView` loads it when the panel appears. Each mounted panel gets a separate JavaScriptCore worker and its own native registry.",
    terms: ["panel script", "bundled JavaScript", "JavaScriptCore", "embed", "install"],
    related: ["ForeignView", "NativeRegistrar"],
    consumer: studio("Editor", "Choose a renderer in Swatchbook"),
    members: {
      "init(script:install:)": "Pass a file URL to a nonempty local `.js` file of at most 16 MiB. The optional installer runs on the main actor before the worker starts. It can throw to stop startup. If you change the installer without changing the URL, give the view a new identity.",
    },
  },
  ForeignView: {
    summary: "Mount a TypeScript panel inside a SwiftUI scene while Swift keeps ownership of the window.",
    declaration: "The worker runs JavaScript on a private serial queue. Swift applies accepted updates and delivers decoded messages on the main actor. Input and message JSON can each be at most 4 MiB. Keep Swift’s message type in sync with the panel’s `send` payload.",
    terms: ["ForeignViewsEmbedded", "embed a panel", "SwiftUI host", "panel lifetime", "JavaScriptCore", "ForeignView.input", "ForeignView.onMessage"],
    related: ["ForeignProgram", "ForeignViewError", "OffscreenHost"],
    consumer: { title: "Exercise the AppKit, React and Solid panels", source: nativePackage + "/Tests/ForeignViewsEmbeddedTests/EmbeddedTests.swift#L84" },
    members: {
      "init(_:input:onMessage:failure:)": "Pass a typed program and an equatable input. Each successfully decoded message invokes `onMessage`. The `failure` builder replaces the panel after a load, script, message or native update error. Use this form to offer a retry button.",
      "init(_:input:onMessage:)": "Use the built-in `Text` fallback to display the error message. The callback and input updates behave the same as in the initializer with a custom failure view.",
      body: "Changing the input sends an update to the existing worker. Changing the script URL or SwiftUI identity creates a new session. On disappearance the host stops the worker, releases the native tree and ignores late messages.",
    },
  },
  ForeignViewError: {
    summary: "Show a panel failure and give the user a way to restart the failed session.",
    declaration: "A failed session stops before SwiftUI displays the fallback. Check the bundled resource, the installed module contracts and the message’s JSON shape. After fixing the cause, change `.id` to restart at the same URL.",
    terms: ["retry", "panel failure", "Panel message does not match the Swift type", "ForeignView.failure"],
    related: ["ForeignView", "ForeignProgram"],
    consumer: studio("Editor", "Retry a failed Swatchbook panel"),
    members: {
      message: "The host keeps the first 4,096 characters of the diagnostic. Display it as verbatim text in a developer-facing fallback. Avoid interpreting message text as a stable error code.",
      errorDescription: "Returns `message` through Foundation’s `LocalizedError` interface so standard error presentation can use the same diagnostic.",
    },
  },
  OffscreenHost: {
    summary: "Mount a SwiftUI view in a hidden macOS window for a standalone verification run.",
    declaration: "Choose this path at the executable entry point before calling `App.main()`. The host runs AppKit’s event loop on the main actor. Arrange for the check to terminate the process or close the window when it finishes.",
    terms: ["FOREIGN_VIEWS_OFFSCREEN", "hidden window", "headless SwiftUI test", "verify panel"],
    related: ["EmbeddedDebug", "ForeignView"],
    consumer: studio("Swatchbook", "Select the hidden Swatchbook host"),
    members: {
      isRequested: "Reads the process setting `FOREIGN_VIEWS_OFFSCREEN=1`. Set it before launching the executable so the host can select its activation policy before AppKit starts.",
      "run(size:content:)": "Provide a content size in points and a SwiftUI view builder. The host lays out the view offscreen and runs the application loop. It exits with failure if offscreen mode is missing or the activation policy cannot be applied.",
    },
  },
  EmbeddedDebug: {
    summary: "Save a development snapshot of the host’s own window when a PNG path is configured.",
    declaration: "This namespace is available only in debug builds. Guard the call with `#if DEBUG`. The offscreen host already requests its own snapshot, so a second request there can race the first write.",
    terms: ["FOREIGN_VIEWS_SNAPSHOT", "FOREIGN_VIEWS_SNAPSHOT_DELAY", "snapshot", "screenshot"],
    related: ["OffscreenHost"],
    consumer: studio("Swatchbook", "See the debug-only window hook"),
    members: {
      "snapshotIfRequested(_:)": "Schedules a capture on the main actor when `FOREIGN_VIEWS_SNAPSHOT` ends in `.png`. Keep the window alive until the write completes. `FOREIGN_VIEWS_SNAPSHOT_DELAY` defaults to 1.25 seconds. Check the snapshot log for a failed capture or unwritable destination.",
    },
  },

  NativeComponent: {
    summary: "Back a native module with a retained AppKit object that can update without replacing its view.",
    declaration: "Conform on the main actor. The host decodes options and prepares state for the entire batch before it creates or updates a control. A later validation error can reject that batch, so keep preparation free of side effects. Put AppKit work in the initializer, update and child callbacks.",
    terms: ["ForeignViewsModules", "custom AppKit control", "native module", "prepare state", "component registration", "imperative command"],
    related: ["NativeObject", "NativeRegistrar", "NativeControllerComponent", "NativeCommandComponent", "NativeContext", "NoNativeCommand"],
    consumer: { title: "Inspect Scope’s native color well", source: "apps/scope/src/native/GridInk.swift" },
    members: {
      Options: "The host decodes these fields from the component’s JSON configuration before preparation. Use the generated options type for a declared module so field names match the TypeScript encoder.",
      State: "The prepared value retained between accepted updates. It defaults to `Options`. Choose a separate type to keep a decoded payload, an index or another reusable result.",
      Command: "The decodable, sendable request accepted by `perform`. It defaults to `NoNativeCommand`. Use an enum to restrict the operations available to the script.",
      acceptsChildren: "Return `true` for a container that handles `setChildren`. The registry checks this policy against any explicit child-support value in the registration.",
      "acceptsChildren default": "Returns `false`. The host treats the component as a leaf and rejects attempts to attach child views.",
      "bindings(_:)": "Describe the native fields that can change before a worker response arrives. Each field needs a stable name, a distinct event and the last acknowledged revision.",
      "bindings(_:) default": "Returns an empty array. A one-way control can render its options directly and emit individual events through `NativeContext`.",
      "prepare(_:data:previous:)": "Validate options and optional binary data, then return the next state or throw to reject the transaction. The previous state is nil for a new element. Never mutate a previously accepted reference while preparing a replacement.",
      "prepare(_:data:previous:) default": "Returns the decoded options. Any non-nil binary payload throws `NativeModuleError.unexpectedData`. Implement your own preparation to consume binary input.",
      "init(context:)": "Create the control when the host first needs its AppKit view. Retain the supplied context for target-action handlers and asynchronous completion callbacks.",
      "update(_:)": "Apply accepted state to the existing view on first mount and on subsequent updates. Read revisioned fields through the context to preserve an edit the worker has yet to acknowledge.",
      commandHandler: "The registry uses this closure to deliver decoded commands on the main actor. Use `NativeCommandComponent` to forward requests to `perform`.",
      "commandHandler default": "Components using `NoNativeCommand` return nil. The registry installs no decoder for these controls.",
    },
  },
  NativeCommandComponent: {
    summary: "Receive typed, one-time requests on an AppKit view or controller.",
    declaration: "For a manually registered control, adopt this protocol alongside `NativeComponent` or `NativeControllerComponent`. If your module manifest declares `commands`, the generator adds the conformance. Implement `perform` in your class and use the generated command enum.",
    terms: ["command decoder", "perform", "imperative command", "NativeComponent.Command", "command handler"],
    related: ["NativeComponent", "NativeControllerComponent", "NativeCall", "NoNativeCommand"],
    consumer: { title: "Handle document commands in Folio", source: "apps/folio/src/native/Reader.swift" },
    members: {
      Command: "The decodable, sendable request type shared with the view or controller. Use the generated command enum when a module manifest declares the operations.",
      "perform(_:)": "Execute each validated command once after the batch’s state changes. A command queued before a lazy mount waits for the live control. Removal discards pending commands.",
      commandHandler: "Forwards a validated command to `perform` on the current component. This property satisfies the `NativeComponent.commandHandler` requirement.",
    },
  },
  NativeObject: {
    summary: "Define the AppKit view, child updates and cleanup shared by retained native components.",
    declaration: "Each live component owns a stable view. The host controls placement and outer sizing. Keep delegate, target and observation cleanup with the object that installed those connections.",
    terms: ["NSView", "teardown", "unmount", "retained control", "set children"],
    related: ["NativeComponent", "NativeControllerComponent", "NativeContext"],
    consumer: test("Packet", "Test native identity and removal", 134),
    members: {
      view: "Return the same `NSView` for the component’s mounted lifetime. Changing its contents preserves responder state and the constraints the host installed.",
      "setChildren(_:)": "For a registered container, reconcile the complete ordered list of current child views. Remove stale subviews and keep unchanged children in place when possible.",
      "setChildren(_:) default": "Does nothing. A leaf needs no child reconciliation. A container must implement this method to place its children.",
      "dismantle()": "Disconnect delegates, stop observers and cancel outstanding work on removal. The context is already unmounted, so never rely on a final event from this callback.",
      "dismantle() default": "Does nothing. Override it when your control owns a timer, target, delegate or resource that must be released explicitly.",
    },
  },
  NativeControllerComponent: {
    summary: "Embed one AppKit controller whose containment follows the lifetime of a native element.",
    declaration: "Register through `registerController` and leave child support disabled. The host installs the controller under a real parent, sizes its view, and removes the controller before calling `dismantle`. The controller owns any internal child hierarchy.",
    terms: ["NSViewController", "controller containment", "controller module", "registerController"],
    related: ["NativeComponent", "NativeObject", "NativeRegistrar"],
    consumer: test("Controller", "Check parent containment, focus and teardown"),
    members: {
      controller: "Return a stable controller instance. Keep it alive across updates so the host can preserve containment and first responder state.",
      "view default": "Returns `controller.view` to satisfy `NativeObject.view`. The host attaches the controller to its parent before requesting the view.",
    },
  },
  NativeSwiftComponent: {
    summary: "Render a module as SwiftUI content that can read bindings and wrap the panel’s child views.",
    declaration: "The host decodes the options and validates the bindings before SwiftUI requests the body. SwiftUI may evaluate that body repeatedly. Keep it free of side effects and give asynchronous work a view-scoped lifetime with `.task`.",
    terms: ["SwiftUI module", "ViewBuilder", "custom SwiftUI control", "named slots"],
    related: ["NativeChildren", "NativeRegistrar", "NativeBindingUpdate", "NativeContext"],
    consumer: test("Registry", "Mount a custom SwiftUI group box"),
    members: {
      Options: "Use a decodable, sendable record for the module configuration. SwiftUI modules reject an attached binary payload with `unexpectedData`.",
      Body: "Swift infers the concrete view type from the result builder. A factory can return `some View` without naming its nested layout type.",
      acceptsChildren: "Declare whether callers may supply children. Set this to `true` for both ordinary child content and named slots.",
      slotNames: "List up to 64 unique names in declaration order. Each named group must occur once and in that order. A mismatch rejects the batch before rendering.",
      "slotNames default": "Returns an empty list. When `acceptsChildren` is true, this permits ordinary ordered children without named groups.",
      "bindings(_:)": "Return the current values and acknowledgement revisions for fields edited by SwiftUI. Read the corresponding cells through `NativeContext.binding` inside the body.",
      "bindings(_:) default": "Returns no binding updates. Use this default for a read-only display or a view that emits discrete actions.",
      "body(_:context:children:)": "Build the SwiftUI subtree on the main actor. Use `options` for decoded inputs, `context` for live events and bindings, and `children` for the panel’s nested views.",
    },
  },
  NativeChildren: {
    summary: "Place panel children in the current SwiftUI environment, as one group or by named slot.",
    declaration: "The host supplies these children to a SwiftUI component. Render `children` directly for a normal container. For named slots, use the order declared in `slotNames`. Slot names are validated before the body runs.",
    terms: ["SwiftUI slots", "slot group", "child views", "NativeChildren.Item", "child identity"],
    related: ["NativeSwiftComponent", "NativeRegistrar"],
    consumer: test("Packet", "Reject missing, duplicate and reordered slots", 187),
    members: {
      Item: "A child paired with its mounted element identity. Use the item in a custom SwiftUI layout when the entire group should not share one wrapper.",
      "Item.id": "The unsigned element ID for this mounted child. Use it as the SwiftUI identity when the order changes. It is scoped to this tree.",
      "Item.content": "The type-erased view for this child. Put it in the layout or apply per-item modifiers without creating a separate hosting view.",
      items: "The current children in parent order. Iterate these items when a container needs spacing, labels or decorations around individual children.",
      "content(at:)": "Returns the child at a zero-based index or an empty view for an out-of-range index. The generated slot wrapper uses each slot’s declaration index.",
      body: "Renders the items in order with `ForEach`, preserving the surrounding SwiftUI environment and each child’s identity.",
    },
  },
  NativeRegistrar: {
    summary: "Install the native factories and services a particular host makes available to the script.",
    declaration: "Register on the main actor before mounting the panel. Use a unique versioned identifier such as `example.status@1`. A duplicate or invalid name throws during installation. If an interface fingerprint differs, regenerate both bindings from the same manifest and rebuild the linked host.",
    terms: ["install modules", "register native components", "capability mismatch", "incompatible component interface", "contract fingerprint"],
    related: ["ForeignProgram", "NativeComponent", "NativeSwiftComponent", "NativeService"],
    consumer: test("Registry", "Test registration and contract mismatch"),
    members: {
      "register(_:_:contract:acceptsChildren:)": "Register an AppKit component. Pass its generated contract when present. If you supply a child policy it must match the type’s `acceptsChildren` value. Controller types require `registerController`.",
      "registerController(_:_:contract:)": "Register a controller-backed leaf. The registry checks that the type disallows external children and lets the host manage the controller’s parent.",
      "registerSwiftUI(_:_:contract:)": "Register a SwiftUI factory. Named slots require child support, unique names and at most 64 entries. An invalid declaration throws during registration.",
      "registerService(_:_:contract:)": "Expose a service under a versioned name and a required 32-character lowercase hexadecimal contract. The host compares that contract on every request before starting work.",
    },
  },
  NativeContext: {
    summary: "Send events from a mounted component and read or write its revisioned native fields.",
    declaration: "The host hands each factory a main-actor context tied to one element. It does not keep the element alive. Check `isMounted` before using the result of delayed work and cancel outstanding operations during teardown.",
    terms: ["target action", "native event", "binding revision", "worker acknowledgement", "local edit"],
    related: ["NativeBindingUpdate", "NativeValues", "NativeObject"],
    consumer: test("ControlBinding", "Preserve AppKit edits during delayed worker replies"),
    members: {
      isMounted: "Returns true while the owning element is live. A retained context can outlive that element. Further events and binding writes are ignored after removal.",
      "emit(_:)": "Queue an event with a JSON null payload. Use this for an action such as a close request that carries no additional data.",
      "emit(_:_:revision:)": "Encode the named event and its value. The default revision is zero. The host drops an invalid native field, an encoding failure or an event exceeding 4 MiB after JSON encoding. Use binding setters for revisioned edits.",
      "binding(_:fallback:)": "Returns a SwiftUI binding to the live cell of the matching name and type. A missing field or type mismatch produces a constant binding containing the fallback. Repeated body calls share the underlying value.",
      "boundValue(_:fallback:)": "Read the latest accepted value of the requested type or the supplied fallback. A pending local edit wins over an older worker reply.",
      "setBoundValue(_:_:)": "Submit a changed scalar of the registered type. The cell advances its revision only if the event can be encoded and queued. Equal values, unsupported values and writes after removal have no effect.",
    },
  },
  NativeBindingUpdate: {
    summary: "Describe the last value and revision a worker has accepted for one editable native field.",
    declaration: "Return these records from `bindings` during preparation. A mounted element accepts up to 64 fields with distinct names and events. Keep each name, event and Swift scalar type stable. The host commits matching revisions only after validating the full batch.",
    terms: ["binding acknowledgement", "two-way data", "revision token", "stale worker update"],
    related: ["NativeContext", "NativeSwiftComponent", "NativeValues"],
    consumer: test("Packet", "Exercise stale replies and monotonic revisions", 368),
    members: {
      "init(_:_:event:revision:)": "Use a `Bool`, `String`, finite `Double` or JavaScript-safe `Int`. Pass the event name and the worker’s acknowledged revision. Nil means zero. An older revision preserves the pending local value. A negative or future revision causes the host to reject the batch.",
    },
  },
  NativeCall: {
    summary: "Decode a named service or component request into a Swift command with a known argument type.",
    declaration: "Read the name first and switch over the methods the module declares. Decode a required argument with `value` or enforce an argument-free request with `noValue`. Reject unknown names before scheduling work or touching a control.",
    terms: ["command decoder", "service argument", "invalidCommand", "no argument"],
    related: ["NativeComponent", "NativeService", "NativeModuleError"],
    consumer: test("Service", "Decode typed service arguments"),
    members: {
      name: "The request’s string selector. Compare it with the names in the contract to choose the expected payload type.",
      "init(_:)": "Reads the keyed envelope from a decoder. A missing or non-string `name` throws a decoding error before a method can be selected.",
      "noValue()": "Requires the `value` key to be absent. An explicit JSON null still counts as a supplied argument and throws `invalidCommand`.",
      "value(_:)": "Decodes the required `value` as the supplied type. Decoding errors propagate. For a `NativeFieldValue` payload, a failed field-budget or scalar check throws `invalidCommand`.",
    },
  },
  NoNativeCommand: {
    summary: "Keep a native component free of imperative commands while still accepting ordinary state updates.",
    declaration: "This empty enum is the default `NativeComponent.Command`. The registry installs no command decoder for this type. To add an operation, use `NativeCommandComponent` with a decodable, sendable command type and implement `perform`.",
    terms: ["disable commands", "no command decoder", "NativeComponent.Command"],
    related: ["NativeComponent", "NativeCommandComponent", "NativeCall"],
    consumer: test("Packet", "Check command acceptance and control lifetime", 249),
    members: {
      "init(from:)": "Always throws `NativeModuleError.invalidCommand`. No payload can construct a valid instance of this empty enum.",
    },
  },
  NativeModuleError: {
    summary: "Diagnose a rejected native payload, command, binding or field value before retrying the update.",
    declaration: "The host validates an entire batch before applying it. Correct the rejected input and submit the change again. Service methods that need a user-facing failure should throw `NativeServiceFailure` inside their operation.",
    terms: ["rejected update", "validation errors", "invalid data", "native module diagnostics"],
    related: ["NativeComponent", "NativeBindingUpdate", "NativeFieldValue", "NativeServiceFailure"],
    consumer: test("NativeField", "Reject malformed native records before delivery"),
    members: {
      unexpectedData: "A binary payload reached a factory that accepts only options. Remove the payload or supply an AppKit preparation method that validates it.",
      invalidCommand: "A method or its argument did not satisfy the declared command shape. Check the name, whether `value` must be absent, and the field constraints.",
      invalidBinding: "A binding name, value type, event or revision conflicts with the mounted cell. Check for duplicate fields and future acknowledgement numbers.",
      invalidValue: "A scalar, collection, adapter or shared budget rejected a value. Check finite numbers, safe integers, array length and the total UTF-8 size.",
    },
  },
  NativeBudget: {
    summary: "Bound the amount of structured data one native value can contribute to a request or event.",
    declaration: "Start once per root value and pass the same budget by reference through every nested record. The initial limits are 65,536 units and 4 MiB of string content in UTF-8. JSON envelopes and services also have their own encoded byte limits.",
    terms: ["field budget", "nested records", "payload limit", "65536", "UTF-8"],
    related: ["NativeFieldValue", "NativeModuleError"],
    consumer: test("NativeField", "Exercise the budget across nested arrays", 63),
    members: {
      "init()": "Creates a fresh allowance. Initializing a second budget inside a child’s validator would bypass the shared limit.",
      "take()": "Consumes one unit. Call it once for a custom record, then validate its fields. When no units remain, the next call throws `NativeModuleError.invalidValue`.",
    },
  },
  NativeFieldValue: {
    summary: "Validate a typed field, array or nested record against the same limits as the script encoder.",
    declaration: "Generated records conform automatically. A handwritten record should charge its container once and pass the same inout budget to each present field. The module also adds validation directly to six Swift standard-library types.",
    terms: ["validate native value", "record validation", "safe integer", "array length", "field budget"],
    related: ["NativeBudget", "NativeCall", "NativeModuleError"],
    consumer: test("NativeField", "Validate records used by views, commands and events"),
    members: {
      "validateNative(_:)": "Charge the current value and validate its contents recursively. Throw on a limit violation. The host can reject the value before it reaches an event handler or a native control.",
      "Array.validateNative(_:)": "Accepts up to 4,096 elements. Consumes one unit for the array, then validates each element against the remaining shared budget.",
      "Optional.validateNative(_:)": "A missing value costs nothing. A present value delegates to the wrapped type’s validator using the same budget.",
      "Bool.validateNative(_:)": "Consumes one unit for either boolean value. It never coerces a number or a string to a boolean.",
      "String.validateNative(_:)": "Consumes one unit and subtracts the string’s UTF-8 byte count from the shared 4 MiB allowance. A multibyte character can use more than one byte.",
      "Double.validateNative(_:)": "Rejects NaN and both infinities. A finite number consumes one unit.",
      "Int.validateNative(_:)": "Accepts integers from −9,007,199,254,740,991 through 9,007,199,254,740,991 so a JavaScript number can preserve the value exactly. Each accepted integer consumes one unit.",
    },
  },

  NativeService: {
    summary: "Expose a typed asynchronous operation to a script without allocating a native view.",
    declaration: "Register the service once per host. Requests run independently and may finish out of order. The host decodes and prepares them off the main actor, with up to 64 pending calls per surface. Move only UI-specific work to the main actor.",
    terms: ["asynchronous service", "request reply", "registerService", "cancel request", "AbortSignal"],
    related: ["NativeCall", "NativeServiceOperation", "NativeServiceFailure", "NativeRegistrar"],
    consumer: test("Service", "Run service calls, cancellation and bounded failures"),
    members: {
      "prepare(_:)": "Select the declared method, decode its argument and return a sendable operation. A preparation error becomes `invalidInput`. Put the actual asynchronous work and any recoverable service errors inside the operation.",
    },
  },
  NativeServiceOperation: {
    summary: "Run a prepared service action and return either a bounded JSON value or a void reply.",
    declaration: "Capture validated, sendable inputs. Cancellation is cooperative. Check `Task.checkCancellation()` during long work and use cancellable APIs. An aborted request cannot deliver a late reply, but it occupies a pending slot until the task actually returns.",
    terms: ["service task", "cooperative cancellation", "void reply", "resultLimit", "256 KiB"],
    related: ["NativeService", "NativeServiceFailure", "NativeFieldValue"],
    consumer: test("Service", "Exercise both return types and cancellation"),
    members: {
      "init(_:) value": "Run an async closure that returns a typed value. The host checks cancellation, validates the result, encodes JSON and rejects a reply over 256 KiB with `resultLimit`.",
      "init(_:) void": "Run an async closure with no return value. Successful completion encodes JSON `null`. Spell out `() -> Void` when the closure only throws and overload selection is ambiguous.",
    },
  },
  NativeServiceFailure: {
    summary: "Send the caller an explicit error code and a bounded explanation it can safely display.",
    declaration: "Throw this error inside a service operation. An unrelated Swift error becomes the generic `failed` response, preventing accidental disclosure of system details. Errors while decoding or preparing a request become `invalidInput`.",
    terms: ["service rejection", "service error", "error code", "invalidInput", "resultLimit"],
    related: ["NativeService", "NativeServiceOperation"],
    consumer: { title: "Handle a closed document or long query in Folio", source: "apps/folio/src/native/Index.swift" },
    members: {
      code: "A short identifier for choosing recovery behavior. Keep it stable across versions so callers can handle each case without parsing the message.",
      message: "A short explanation for the caller. Include an actionable correction and omit private data, local paths and underlying system errors.",
      "init(_:_:)": "Builds a failure from the first 64 UTF-8 bytes of the code and the first 2,048 bytes of the message. A multibyte sequence cut at that boundary decodes with a replacement character.",
    },
  },

  NativeValueAdapter: {
    summary: "Map a serializable scalar to the platform value a native control expects.",
    declaration: "Validate the wire representation without relying on UI state or side effects. Conversion to and from the platform value runs on the main actor. Use `NativeValues` to apply these rules consistently to SwiftUI bindings and AppKit actions.",
    terms: ["wire format", "custom adapter", "picker conversion", "scalar adapter"],
    related: ["NativeValues", "UnixMilliseconds", "AppKitColorRGBA8", "SwiftUIColorRGBA8"],
    consumer: test("NativeValue", "Implement a percentage adapter", 25),
    members: {
      Wire: "The equatable, sendable representation that crosses the script boundary. It must support Codable and field validation. For revisioned cells, use one of the supported scalar types.",
      Value: "The value the platform control displays, such as `Date` or `NSColor`. The adapter keeps this native representation on the Swift side.",
      "accepts(_:)": "Return true only for wire values the adapter can decode. This check may run for a transaction that never commits. Keep it deterministic and free of side effects.",
      "accepts(_:) default": "Returns true. Override this method for additional constraints, such as an allowed date range or a packed color’s bit width.",
      "decode(_:)": "Convert an accepted wire value into the platform representation on the main actor. The conversion is nonthrowing, so reject unsupported values during validation.",
      "encode(_:)": "Convert a native edit back to its wire type. Return nil when the edit cannot be represented. The binding helpers skip that write and preserve the accepted value.",
    },
  },
  NativeValues: {
    summary: "Apply a value adapter consistently during preflight, SwiftUI binding writes and AppKit edits.",
    declaration: "Validate incoming wire options before decoding them. On write, the helpers encode the platform value, run the native field checks and ask the adapter whether the encoded value is accepted. A failed check leaves the stored value untouched.",
    terms: ["adapter validation", "binding conversion", "picker correction", "quantized edits"],
    related: ["NativeValueAdapter", "NativeContext", "UnixMilliseconds"],
    consumer: test("NativeValue", "Verify SwiftUI and AppKit use the same revisioned field", 34),
    members: {
      "validate(_:_:)": "Checks the adapter’s `accepts` predicate and throws `NativeModuleError.invalidValue` when it fails. Keep the ordinary field-budget check in the value’s decoder as well.",
      "value(_:_:)": "Decodes the supplied wire value on the main actor. This helper assumes the input has already passed validation.",
      "binding(_:_:)": "Returns a binding that decodes on read and forwards accepted encodings to the original binding. It preserves the SwiftUI transaction and ignores invalid writes.",
      "edit(_:_:in:field:)": "Submit an AppKit edit, then read back the cell and decode the actual accepted value. Assign it to the control to correct rounding or rejected input. A missing field, type mismatch or unmounted context returns nil.",
    },
  },
  UnixMilliseconds: {
    summary: "Bridge a JavaScript millisecond timestamp and a Swift `Date` for a native date picker.",
    declaration: "The integer represents an instant relative to midnight UTC on January 1, 1970. A date picker still formats that instant using the user’s calendar and time zone. Use a separate representation for a calendar day that must stay fixed across time zones.",
    terms: ["epoch", "timestamp", "DatePicker", "milliseconds since 1970"],
    related: ["NativeValues", "NativeValueAdapter"],
    consumer: test("NativeValue", "Verify date precision and bounds", 72),
    members: {
      "accepts(_:)": "Accepts integer milliseconds from −62,135,596,800,000 through 253,402,300,799,999, covering Gregorian years 1 through 9999 in UTC.",
      "decode(_:)": "Divides the validated millisecond count by 1,000 and creates a `Date` measured in seconds since the Unix epoch.",
      "encode(_:)": "Rounds the instant to the nearest millisecond and returns nil when it cannot fit in the supported range.",
    },
  },
  AppKitColorRGBA8: {
    summary: "Convert one unsigned 32-bit sRGB value to an AppKit color and back, including alpha.",
    declaration: "Store the four channels in `0xRRGGBBAA` order. A fully opaque color ends in `FF`. The adapter converts to sRGB and quantizes each channel to eight bits, so wider color gamuts can lose detail.",
    terms: ["NSColor", "sRGB", "RGBA", "alpha", "NSColorWell"],
    related: ["SwiftUIColorRGBA8", "NativeValues"],
    consumer: test("NativeValue", "Check all four sRGB channels", 84),
    members: {
      "accepts(_:)": "Returns true for an integer representable as `UInt32`, from zero through 4,294,967,295.",
      "decode(_:)": "Unpacks the high byte as red, then green and blue, with alpha in the low byte. Each channel is divided by 255 to create an sRGB `NSColor`.",
      "encode(_:)": "Converts to sRGB, clips each finite channel to zero through one, rounds to a byte and packs the result. Returns nil when a solid sRGB color is unavailable.",
    },
  },
  SwiftUIColorRGBA8: {
    summary: "Expose a packed sRGB value as a SwiftUI `Color` while keeping opacity editable.",
    declaration: "This adapter uses the same `0xRRGGBBAA` format as the AppKit adapter. Encoding resolves a dynamic SwiftUI color for the current appearance. The stored integer represents that concrete color.",
    terms: ["SwiftUI Color", "ColorPicker", "sRGB", "RGBA", "opacity"],
    related: ["AppKitColorRGBA8", "NativeValues"],
    consumer: test("NativeValue", "Round-trip SwiftUI and AppKit picker colors", 84),
    members: {
      "accepts(_:)": "Uses the AppKit adapter’s unsigned 32-bit range check. Supply the alpha byte even when the picker starts fully opaque.",
      "decode(_:)": "Builds a SwiftUI color from the four sRGB channels of the validated integer. The least significant byte controls opacity.",
      "encode(_:)": "Resolves the SwiftUI color through `NSColor`, then uses the AppKit encoder. Returns nil if the result cannot be represented as a solid sRGB color.",
    },
  },
};
