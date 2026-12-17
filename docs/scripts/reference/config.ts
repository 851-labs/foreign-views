import { parseModule } from "../../../packages/core/src/generator";
import { pageId, type ApiEntry, type ApiPage, type Example } from "../../src/reference/model";
import { configObjects, readConfigSource } from "./config-schema";

const projectPath = "api/config/foreign-views";
const modulePath = "api/config/module";
const starter = "tools/starters/reading-module.json";
const fixtures = "packages/core/tests/fixtures/";
const service = fixtures + "services/module.json";
const controls = fixtures + "controls/module.json";
const scope = "apps/scope/foreign-views.json";

type Field = Pick<ApiEntry, "summary" | "role" | "details" | "examples" | "links" | "terms"> & { sample: unknown };
function field(sample: unknown, summary: string, extra: Partial<Field> = {}): Field {
  return { sample, summary, role: "Optional", ...extra };
}

const required = "Required";
const conditional = "Conditional";
const choose = "Choose one";
const version = "Use a major and minor version, from `26.0` to `99.99`, without leading zeros. The build SDK must contain the API. On earlier systems the host skips registration. If the view is optional, leave it out of `requires` and check `supportsNativeView` before using it.";
const identifier = "Use 1–64 ASCII letters, digits or underscores, starting with an uppercase letter. Choose a distinct name outside the reserved Swift and SDK names.";
const nativeName = "Start with an ASCII letter. The base name can contain letters, digits, underscores, periods and hyphens, up to 120 characters. Append `@` and a major version from 1 to 999999 without leading zeros. The SDK reserves `appkit.` and `foreign.`.";
const valueTypes = "Use `string`, `boolean`, a finite `number`, a safe `integer` or a record declared here. Append `[]` for one array dimension. Arrays accept up to 4,096 items.";
const records = field({ Query: { text: "string", start: "integer?" } },
  "Define 1–64 record types local to this declaration. Each type maps 1–64 fields to property types.", {
    details: [
      "Start a record name with an uppercase letter and a field name with a lowercase letter. Use up to 64 ASCII letters, digits and underscores. Avoid generated type suffixes such as `Options` and reserved field names such as `constructor`.",
      valueTypes + " Append `?` to make a field optional, as in `Hit[]?`. Record references may nest eight levels. If you see `Circular native record`, replace a back reference with an ID.",
    ],
    links: [
      { id: "module-records", title: "Records and arrays" },
      { source: "packages/core/src/records.ts", title: "Field and value checks" },
      { source: "apps/tidepool/src/native/module.json", title: "Tidepool’s nested cursor" },
    ],
  });

const argumentsBase = {
  label: field("_", "Copy the Swift argument label, or use `_` to omit it. A named label starts with a letter and accepts up to 64 ASCII letters, digits and underscores.", { role: required }),
  value: field("title", "Read an unbound scalar prop. A trailing `?` on its type makes the Swift value optional. The Swift overload must accept that type.", { role: choose }),
  binding: field("value", "Pass a writable binding for a prop listed in `bindings`. Use the prop name here and reserve its paired event for native edits.", { role: choose }),
  action: field("onReset", "Pass a closure that fires a declared `void` event. A callback that receives a value needs a handwritten Swift view.", { role: choose }),
  slot: field("caption", "Pass a view builder that returns the named slot. Declare the name in `slots` and supply content when constructing the view.", { role: choose }),
};

const palette = {
  module: "PaletteControls", sources: ["Panel.swift"],
  packages: ["InkLabels", "TitleFormat"].map(product => ({ path: "../../../Color Kit", product })),
  views: [{ type: "SwatchPanel", name: "test.swatch-panel@1", kind: "swiftui", props: {}, events: { onReady: "string" } }],
};

function moduleExample(value: unknown, source: string, title: string, note: string): Example {
  parseModule(value);
  return { language: "json", code: JSON.stringify(value, null, 2), source, title, note };
}

export async function configPages(read = readConfigSource): Promise<ApiPage[]> {
  const objects = await configObjects(read);

  function section(prefix: string, title: string, summary: string, fields: Record<string, Field>): ApiPage["sections"][number] {
    const object = objects.get(prefix);
    if (!object) throw Error("No validator for " + (prefix || "module.json"));
    objects.delete(prefix);
    for (const key of object.fields) {
      if (!Object.hasOwn(fields, key)) throw Error("Undocumented configuration field " + prefix + "." + key);
    }
    const parent = prefix === "project" ? "" : prefix;
    const filename = prefix === "project" ? "foreign-views.json" : "module.json";
    const plain = (path: string) => path.replaceAll("[]", "").replaceAll(".*", "");
    const entries = Object.entries(fields).map(([name, { sample, terms = [], ...entry }]) => {
      if (!object.fields.includes(name)) throw Error("Stale configuration field " + prefix + "." + name);
      const path = parent ? parent + "." + name : name;
      const key = plain(path).replaceAll(".", "-");
      const aliases = [path, plain(path), filename + "." + path, filename + "." + plain(path),
        plain(path).split(".").slice(-2).join("."), ...terms];
      return { name, key, ...entry, signature: JSON.stringify(name) + ": " + JSON.stringify(sample),
        source: object.source, terms: [...new Set(aliases)] };
    });
    return { key: "fields-" + (plain(prefix).replaceAll(".", "-") || "module"), title, entries,
      summary: (parent ? "`" + parent + "` · " : "") + summary };
  }

  const project: ApiPage = {
    path: projectPath, group: "Configuration", title: "foreign-views.json",
    summary: "Choose the local native modules to compile into one app. Save this file at the root of the project you pass to the module generator.",
    source: "tools/cli/modules.ts", terms: ["app manifest", "project configuration", "module directories"],
    context: ["Bun", "JavaScriptCore", "Swift-owned panels", "Development"],
    details: [
      "Omit the file for an app with no local modules. When it exists, the only key is `modules`. Each listed directory needs its own `module.json`. Include only code you trust to run in the app.",
      "The generator writes `src/foreign-views.generated.ts` in a starter. In a flat project it writes `foreign-views.generated.ts` beside the manifest. Edit the two JSON inputs and regenerate after a contract change. Restart the host after editing Swift code or package resources.",
    ],
    examples: [
      { title: "One module in the app’s native directory", language: "json", source: scope, code: (await read(scope)).trim(),
        note: "In Scope this loads PlaybackRate.swift and GridInk.swift through src/native/module.json. A new starter can use the Stepper declaration on the module.json page in the same location." },
      { title: "From a generated project with Bun dependencies installed", language: "sh",
        code: "bun run modules\nbun run modules --check",
        note: "The first command generates TypeScript bindings. The second checks them without writing. Neither opens a window or compiles Swift." },
    ],
    links: [
      { id: "native-modules", title: "Native modules" }, { id: "scope", title: "Scope" },
      { id: "module-manifest", title: "Connect the two manifests" },
      { id: pageId(modulePath), title: "Write module.json" },
      { id: "api-cli-project--modules", title: "Generate bindings in a starter" },
      { id: "extensions-contract", title: "Connect an inbox’s views and search service" },
      { source: "apps/scope/src/native/module.json", title: "Scope’s two declarations" },
      { source: "tools/tests/modules.test.ts", title: "Generator tests" },
    ],
    sections: [section("project", "Module directories", "Paths start at the directory that contains this file.", {
      modules: field(["./src/native"], "List 1–128 trusted directories. Each entry must be a nonempty relative path with no NUL character. A sibling module can use a path such as `../SharedControls`.", {
        role: required, terms: ["Stale generated bindings", "ForeignViews.generated.swift", "No foreign-views.json"],
        details: [
          "If the generator reports `No foreign-views.json`, check the directory argument. In the SDK checkout, `scope` selects `apps/scope` and `./scope` selects a directory beside the checkout’s package.json.",
          "`List 1–128 module directories` also appears for an extra top-level key. Remove unsupported keys. If a file is missing, check the path to each module directory and then the filenames in its `sources` list.",
          "Each target, versioned name and generated type must be distinct across the app. If two paths lead to the same module, keep one entry. The app builder links every listed module even when it omits unused built-in controls.",
          "After `Stale generated bindings`, rerun the generator without `--check` and rebuild. If it refuses to overwrite handwritten code, move your code to a different filename before trying again.",
        ],
        examples: [
          { title: "From the SDK checkout with Bun dependencies installed", language: "sh",
            code: "bun run modules --check scope\nbun run modules --swift --check benchmarks/embedded",
            note: "Both checks run without opening windows or writing files. The first checks apps/scope. The second checks both languages for the Swift-owned panel." },
          { title: "From the same checkout when updating the Swift-owned panel", language: "sh",
            code: "bun run modules --swift benchmarks/embedded",
            note: "This also writes ForeignViews.generated.swift in each module directory. Include it in the corresponding Swift target and call ForeignViewsBindings.install(in:) during registration. No window opens." },
        ],
        links: [
          { id: "api-cli-checkout--modules", title: "Generator flags in the SDK checkout" },
          { id: "embedded-modules", title: "Register a Swift-owned module" },
          { source: "benchmarks/embedded/native/ForeignViews.generated.swift", title: "Generated Swift bindings" },
        ],
      }),
    })],
  };

  const reading = JSON.parse(await read(starter));
  const mixer = JSON.parse(await read(controls));
  const stepper = { module: reading.module, views: reading.views.filter((view: { type: string }) => view.type === "SystemStepper") };
  const slider = { module: mixer.module, views: mixer.views.filter((view: { type: string }) => view.type === "Gain") };

  const module: ApiPage = {
    path: modulePath, group: "Configuration", title: "module.json",
    summary: "Describe one Swift target, its views and its async services. Put this file in a directory listed in `foreign-views.json`.",
    context: ["Bun", "JavaScriptCore", "Swift-owned panels", "Development"],
    terms: ["native module manifest", "SwiftUI declaration", "AppKit control", "binding generator"],
    source: "packages/core/src/generator.ts",
    details: [
      "For a built-in SwiftUI view use `initializer`. For a simple AppKit control use `control`. Supply Swift sources for custom rendering, retained controllers and service methods.",
      "The generator checks the JSON shape. Swift checks actual types, overloads, setters and availability at build time. If you see `Unexpected key`, check which object owns that field. A generated `contract` belongs in the output only.",
      "After editing the manifest, regenerate the bindings and rebuild the host. In an existing module, merge new declarations into the arrays to preserve the other exports.",
    ],
    examples: [
      moduleExample(stepper, starter, "A Stepper in src/native/module.json",
        "This is the Stepper from the reading starter. In a generated project, point foreign-views.json at ./src/native and run bun run modules from the project root. It creates SystemStepper and SystemStepperView in src/foreign-views.generated.ts without opening a window."),
    ],
    links: [
      { id: pageId(projectPath), title: "Select this module in foreign-views.json" },
      { id: "native-modules", title: "Native modules" }, { id: "folio", title: "Folio" },
      { id: "module-manifest", title: "Connect the two manifests" }, { id: "extensions-contract", title: "Design the control and service" },
      { source: "packages/core/tests/generator.test.ts", title: "Accepted and rejected declarations" },
      { source: "tools/starters/reading.ts", title: "Reading starter" },
    ],
    sections: [
      section("", "Module fields", "Provide at least one view or service. A single module can contain both.", {
        module: field("SystemControls", "Name the Swift target. Keep target names unique across the app, even when compared without case.", {
          role: required, details: [identifier, "A duplicate target or generated type causes `Duplicate native module or component`. Rename the conflicting declaration. The builder reserves `ForeignViewsNative`, `ForeignViewsModules`, `ForeignViewsEmbedded` and `ForeignViewsWindow`."],
          links: [{ source: "packages/core/src/manifest.ts", title: "Reserved identifiers" }],
        }),
        sources: field(["PlaybackRate.swift", "GridInk.swift"], "List handwritten Swift files in this directory. Include a source for every handwritten view and for services. A module of generated controls can omit this list.", {
          role: conditional, details: [
            "Each file must be a regular file with a lowercase `.swift` extension. Start its 1–120 character stem with an ASCII letter and use only letters, digits, underscores, plus signs and hyphens. Paths and names that differ only in case are rejected.",
            "The names `Package.swift`, `main.swift` and `Bindings.swift` are reserved. Leave the generated `ForeignViews.generated.swift` out of this list.",
          ],
          links: [{ source: "apps/scope/src/native/module.json", title: "Two Swift sources in Scope" }],
        }),
        views: field([{ type: "Spinner", name: "reader.spinner@1", kind: "swiftui", initializer: { type: "ProgressView", arguments: [] } }],
          "Declare the components this module exposes. An omitted array defaults to empty and requires a nonempty `services` array.", {
            role: conditional,
            details: ["The generated file exports a definition for each component plus a class such as `SpinnerView`. Pass `requiredViews` to the app’s `requires` option to check all the views before mounting."],
            links: [{ id: "extensions-bindings", title: "Use the generated class" }],
          }),
        services: field([{ type: "BookIndex", name: "test.index@1", methods: { count: { input: "void", output: "integer" } } }],
          "Expose asynchronous Swift operations. Supply a nonempty array when present. A service-only module can omit `views`.", {
            role: conditional, details: ["The generator exports `requiredServices` alongside `requiredNative`, which combines views and services. Use the combined list to check both contracts at startup."],
            links: [{ source: "apps/folio/src/native/module.json", title: "A document controller and an index service" }],
          }),
        packages: field(palette.packages, "Link 1–128 trusted local Swift package products to this module’s target. Omit the array when no products are needed.", {
          details: ["List each path and product pair once. Multiple products can come from one package. SwiftPM evaluates the package manifest and resolves its dependencies during the build."],
          links: [{ id: "module-packages", title: "Use a local library" }],
        }),
      }),
      section("views[]", "View declarations", "Each view has an exported type, a versioned name and a rendering kind.", {
        type: field("PlaybackRate", "Choose the exported TypeScript definition and the prefix of the generated Swift helpers. For a handwritten view this also names the Swift implementation.", {
          role: required, details: [identifier, "Leave room for generated names. For example, `PlaybackRate` also generates `PlaybackRateView` and `PlaybackRateOptions`."],
        }),
        name: field("scope.playback-rate@3", "Choose the versioned component ID used during native registration. Change its major version when introducing an incompatible public contract.", {
          role: required, details: [nativeName,
            "The generator adds an interface fingerprint. If you see `Missing or incompatible native component`, rebuild from the same manifest as the TypeScript client and confirm the host registered the view."],
          links: [{ source: "packages/core/src/modules.ts", title: "Capability and property checks" }],
        }),
        kind: field("swiftui", "Choose `swiftui` for SwiftUI content, `appkit` for a retained NSView or `controller` for an NSViewController that owns its native contents.", {
          role: required, details: ["A handwritten AppKit view conforms to `NativeComponent`. A controller conforms to `NativeControllerComponent`. A handwritten SwiftUI view receives its generated options and events."],
          links: [{ id: "module-appkit", title: "Bring an NSView" }, { id: "module-controller", title: "Bring an NSViewController" }],
        }),
        props: field({ speed: "number", hint: "string?" }, "Map property names to types. Handwritten views require an object, including `{}` for none. Generated initializers and controls default to `{}`.", {
          role: conditional, details: [
            valueTypes + " Add `?` at the end for an optional prop, as in `string[]?`. Leave an optional value out when absent.",
            "Start names with an ASCII letter. Use at most 100 letters, digits or underscores. Reserve the `on` plus uppercase prefix for events. Host fields such as `layout`, `children`, `data` and `ref` cannot be declared as props.",
            "An `integer` prop named `revision` lets a handwritten view tag events with the snapshot it read. Omit it when using `bindings`.",
          ],
        }),
        events: field({ onRate: "number", onReset: "void" }, "Map names such as `onRate` to their callback payload. Handwritten views must include this object. Generated views default to `{}`.", {
          role: conditional, details: [
            "Start names with `on` and an uppercase letter. Use at most 100 ASCII letters, digits or underscores. " + valueTypes + " Use `void` for a callback with no payload. Optional types ending in `?` are invalid here.",
            "Handlers are optional in the app. A binding event receives the edited value and a `NativeEdit`. Ordinary events receive just the declared payload.",
          ],
        }),
        children: field(true, "Accept ordered child content in a handwritten SwiftUI or AppKit container. The default is `false`. Controllers own their content.", {
          details: ["For separate SwiftUI regions use `slots` and remove `children` entirely. A declaration with both keys fails even when `children` is `false`."],
          links: [{ id: "extensions-swift", title: "Display NativeChildren in a SwiftUI badge" }],
        }),
        slots: field(["label", "heading"], "Name 1–64 distinct SwiftUI content groups. Their declaration order determines the native layout contract.", {
          details: [
            "Start with a lowercase letter and use up to 64 ASCII letters, digits or underscores. Omit `children`. At mount time supply content for every name. The same view instance cannot fill two slots.",
            "SwiftUI exposes each group through the generated slots type. A generated initializer or modifier consumes the name with an argument such as `{ \"label\": \"label\", \"slot\": \"caption\" }`.",
          ],
          links: [{ id: "module-slots", title: "Fill a popover’s label and heading" }, { source: "apps/scope/src/native/PlaybackRate.swift", title: "Scope’s SwiftUI implementation" }],
        }),
        binary: field(true, "Enable a separate optional `data` prop of type `Uint8Array` for a handwritten AppKit component or controller. The default is `false`.", {
          details: ["Keep ordinary properties in `props`. A binary payload can carry a large dataset independently of a layout or configuration change. SwiftUI and generated controls reject binary data."],
        }),
        records,
        commands: field({ zoomIn: "void", show: "Destination" }, "Expose 1–128 operations on a retained AppKit view or controller. Each command names one payload type or `void`.", {
          details: ["Start each name with a lowercase letter and use up to 64 ASCII letters, digits or underscores. " + valueTypes + " Optional payload types are invalid. Call the command on a mounted handle. It runs once and has no return value. Send a result through an event.",
            "Implement `perform` with the generated command enum. The generator adds the `NativeCommandComponent` conformance for you. For example, Folio declares the `Destination` record used by `show`."],
          links: [{ id: "module-commands", title: "Send a command" }, { source: "apps/folio/src/native/Reader.swift", title: "Folio’s document controller" }],
        }),
        bindings: field({ speed: "onRate" }, "Pair each editable prop with its own event. The prop and event must share the same required scalar type.", {
          details: [
            "Declare 1–64 pairs for SwiftUI or one pair for a generated AppKit control. Remove `revision`, `commands` and binary data. An optional prop, array or record cannot back a binding.",
            "The native control updates while the app handles its edit. Write the accepted or corrected value back to the prop. After asynchronous work, check `edit.isCurrent()` to avoid applying a superseded edit.",
          ],
          links: [{ id: "module-bindings", title: "Bind a playback slider" }],
        }),
        initializer: field({ type: "ProgressView", arguments: [] }, "Generate a SwiftUI initializer call. Use scalar props, named slots, bindings and `void` actions. Omit records and ordinary child content.", {
          links: [{ id: "module-initializers", title: "Build a Toggle" }, { id: "api-cli-project--swiftui", title: "Find a supported initializer" }, { source: "packages/core/src/swiftui-generator.ts", title: "SwiftUI generator" }],
        }),
        control: field({ type: "NSSwitch", properties: ["state"] }, "Generate an AppKit NSControl wrapper. Use required scalar props. Write a custom component if you need records, commands, binary data or children.", {
          examples: [moduleExample(slider, controls, "A slider with a renamed value",
            "Use this as src/native/module.json in a generated project. Run bun run modules at the project root to generate GainView. The level prop drives doubleValue after the limits are assigned.")],
          links: [{ id: "module-controls", title: "Choose an AppKit control" }, { id: "api-cli-project--appkit", title: "Check available setters" }, { source: "packages/core/src/control-generator.ts", title: "AppKit generator" }],
        }),
        adapters: field({ dateValue: "UnixMilliseconds" }, "Map 1–64 required scalar props to Swift value adapter types for a generated initializer or control.", {
          details: ["Use an SDK adapter or include the Swift implementation of your own `NativeValueAdapter` in `sources`. Bindings also convert native edits back to the declared scalar type.",
            "AppKit already validates `state`, `minValue`, `maxValue`, `increment` and `numberOfTickMarks`. Remove adapters from those properties."],
          links: [{ id: "module-pickers", title: "Connect dates and colors" }, { source: fixtures + "adapters/Percent.swift", title: "A custom percentage adapter" }],
        }),
      }),
      section("views[].initializer", "SwiftUI initializer", "The generator builds one Swift call and applies modifiers in the listed order.", {
        type: field("Stepper", "Name the SwiftUI type without a module prefix or parentheses. It is independent of the exported view type.", { role: required, details: [identifier] }),
        arguments: field([{ label: "_", value: "title" }, { label: "value", binding: "value" }], "List up to 64 arguments in Swift call order. Use `[]` for a zero-argument initializer.", {
          role: required, details: ["Give each argument a label and exactly one source. Every prop, binding, independent action and slot must be consumed across this call and its modifiers. For `Unused initializer fields`, add the missing argument or remove the unused declaration."],
        }),
        modifiers: field([{ name: "help", arguments: [{ label: "_", literal: "Move one page at a time" }] }], "Apply up to 16 SwiftUI modifiers in order. Repeated calls are allowed. Reordering them changes both the generated call chain and the contract.", {
          links: [{ id: "module-styles", title: "Style a SwiftUI control" }, { source: "packages/core/tests/initializers.test.ts", title: "Argument and modifier tests" }],
        }),
        minimumMacOS: field("27.0", "Gate the SwiftUI factory and registration on the specified macOS version.", { details: [version] }),
      }),
      section("views[].initializer.arguments[]", "Initializer arguments", "Use one label and one of the four field references. Constants and static members are available in modifiers only.", argumentsBase),
      section("views[].initializer.modifiers[]", "Modifier calls", "Each entry represents one method call on the previous SwiftUI value.", {
        name: field("monospacedDigit", "Give the Swift member name without a leading dot or parentheses. Start with a lowercase letter and use up to 64 ASCII letters, digits or underscores. Avoid `self`, `super`, `init` and `deinit`.", { role: required }),
        arguments: field([], "List up to eight arguments in call order. Keep the empty array for calls such as `.monospacedDigit()`.", { role: required }),
      }),
      section("views[].initializer.modifiers[].arguments[]", "Modifier arguments", "Use one label and one source. A modifier can read a scalar prop again. Each binding, action or slot can be consumed only once across the whole chain.", {
        ...argumentsBase,
        member: field("teal", "Supply a static member such as `.teal` by its bare name. The same identifier rules apply as for the modifier name.", { role: choose }),
        literal: field("Move one page at a time", "Supply a boolean, a finite number in the JavaScript safe range or a well-formed Unicode string up to 1,024 UTF-16 code units. The generator escapes strings as data.", { role: choose }),
      }),
      section("views[].control", "AppKit control", "Choose a display with no events, one bound value or one discrete action.", {
        type: field("NSSlider", "Name an AppKit NSControl subclass with `init(frame:)`. Start with `NS` and an uppercase letter. Use up to 64 ASCII letters and digits.", {
          role: required, details: ["The Swift compiler checks that the selected class and its properties work together. For a delegate or a custom lifecycle, implement `NativeComponent` in Swift."],
        }),
        properties: field(["minValue", "maxValue", { property: "doubleValue", value: "level" }], "List up to 64 assignments. A string uses the same name on both sides. An object maps a native property to a different prop.", {
          role: required, details: [
            "Assign each prop exactly once. Set `minValue` and `maxValue` before the value. Choose one value property such as `doubleValue` or `stringValue`. Listing two aliases fails validation.",
            "At runtime the minimum must be at most the maximum, an NSStepper increment must be positive and the tick count must be between 0 and 4,096.",
          ],
        }),
        action: field("onPress", "Route target-action to one declared `void` event. Remove `bindings` for a button press. Use a binding instead for an edited value.", {
          links: [{ source: controls, title: "Button, switch, slider and readout" }],
        }),
        minimumMacOS: field("27.0", "Gate the AppKit factory and registration on the specified macOS version.", { details: [version] }),
      }),
      section("views[].control.properties[]", "Property mappings", "Use both fields for the object form of an assignment.", {
        property: field("doubleValue", "Name one writable control property. Start with a lowercase letter and use up to 64 ASCII letters, digits or underscores.", {
          role: required, details: ["The wrapper owns `target`, `action`, `delegate` and other host-managed properties. Set disabled state, visibility and accessibility through `layout`. For `state`, use a boolean prop."],
        }),
        value: field("level", "Name the required scalar prop from `props`. A bound property also sends edits from this native property back to the app.", { role: required }),
      }),
      section("services[]", "Swift services", "Each declaration exposes a typed asynchronous client and needs a Swift implementation.", {
        type: field("BookIndex", "Name the Swift implementation and the generated TypeScript client. Implement the methods as static Swift functions.", {
          role: required, details: [identifier], links: [{ source: fixtures + "services/Index.swift", title: "BookIndex in Swift" }],
        }),
        name: field("test.index@1", "Give this service a versioned registration ID unique across services and views.", {
          role: required, details: [nativeName, "For `Missing or incompatible native service`, regenerate bindings, rebuild the host and confirm it installed this module’s services."],
        }),
        records,
        methods: field({ search: { input: "Query", output: "Hit[]" } }, "Declare 1–64 named operations. Start each method with a lowercase letter and use up to 64 ASCII letters, digits or underscores.", {
          role: required, details: ["Names such as `then`, `name`, `methods` and `contract` are reserved. The generated client returns a promise. Call it after opening a window or panel."],
          examples: [moduleExample(JSON.parse(await read(service)), service, "A service-only module",
            "Place Index.swift next to this module.json. With the host open, await BookIndex.search({ text: \"harbor\" }) to receive matching titles and page numbers.")],
          links: [{ id: "module-services", title: "Call a Swift service" }, { source: "packages/core/src/services.ts", title: "Service names and request validation" }],
        }),
      }),
      section("services[].methods.*", "Method input and output", "Replace the asterisk with a method name such as `search`. Both keys are required even when a method has no arguments or result.", {
        input: field("Query", "Declare the single argument type. Use `void` for a call without an input. A record groups several values into one argument.", {
          role: required, details: [valueTypes + " An optional field can go inside a record. A top-level input cannot end in `?`."],
        }),
        output: field("Hit[]", "Declare the resolved result type. Use `void` when only completion matters. A method can throw to reject the caller’s promise.", {
          role: required, details: [valueTypes + " Use an empty array for no matches. A top-level output cannot end in `?`."],
        }),
      }),
      section("packages[]", "Local Swift library products", "Resolve each package from the directory containing this module.json.", {
        path: field("../../../Color Kit", "Use a nonblank relative directory path of at most 4,096 characters. The directory must contain a regular `Package.swift` file.", {
          role: required, details: [
            "Avoid a leading slash or tilde, backslashes, colons and control characters. If you see `Missing Package.swift`, count parent directories starting at the module directory. For an app and a package that are siblings, `src/native/module.json` needs three parent steps.",
            "The loader resolves symlinks in the directory path. Use different checkout directory names for distinct packages to avoid ambiguous SwiftPM identities.",
          ],
          examples: [moduleExample(palette, "tools/check/release/swiftpm.ts", "Two products from one sibling package",
            "Place this manifest and Panel.swift in LibraryApp/src/native. Color Kit sits beside LibraryApp. The linked example includes both Swift targets and the package manifest.")],
        }),
        product: field("InkLabels", "Use the library product declared in `Package.swift`. In Swift, import the target module it exposes. For example, the `InkLabels` product exposes `Swatches`.", {
          role: required, details: ["Start with an ASCII letter or underscore. Use up to 128 letters, digits, periods, underscores, plus signs or hyphens. `ForeignViewsNative` and `ForeignViewsModules` are reserved.",
            "The generator checks the directory and product name. SwiftPM checks that the package actually offers the product when building the host."],
          links: [{ source: "tools/check/release/swiftpm.ts", title: "Local package, resources and relocated app" }],
        }),
      }),
    ],
  };

  if (objects.size) throw Error("Undocumented configuration objects " + [...objects.keys()].join(", "));
  return [project, module];
}
