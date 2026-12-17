# TypeScript as a macOS application language

Build the first app with just TypeScript and AppKit. The same components should also work in React and Solid. [Roadmap](../ROADMAP.md) tracks acceptance and links to verification.

## Where to start

Choose who owns the window, then choose how to describe the views. TypeScript can own an AppKit application without JSX. React and Solid can mount the same native components. Swift can also own the scene and give TypeScript just one part of it.

| Goal | API or guide | Working application |
| --- | --- | --- |
| Build a direct AppKit interface | [AppKit](appkit.md), [menus](appkit.md#application-menus) and [paged tables](appkit.md#paging-on-demand) | [Logbook](../apps/logbook/App.ts) |
| Mix controls and a GPU surface | [Embedding in both directions](hybrid.md) | [Scope](../apps/scope/App.ts) |
| Use JSX with native views | [React and Solid](comparison.md) | [Pulse in React](../apps/pulse/App.tsx) and [Solid](../apps/pulse-solid/App.tsx) |
| Reach an Apple API outside the SDK | [Generate a control or link a native module](modules.md) | [Tidepool](../apps/tidepool/App.ts) and [the reading tracker](sdk.md#try-generated-swiftui-controls) |
| Integrate a controller or asynchronous service | [Native controllers](modules.md#bring-an-nsviewcontroller) and [Swift services](modules.md#call-a-swift-service) | [Folio](folio.md) |
| Extend an existing SwiftUI app | [Swift package and local script](embedded.md) | [Swatchbook](../apps/swatchbook/Sources/Editor.swift) |

The common contract is a retained [host tree](../packages/core/src/tree.ts). TypeScript sends compact [updates](architecture.md#a-button-press-in-bytes). Swift checks each batch before applying it. AppKit and SwiftUI own layout and input. Work such as table scrolling, input method composition and frame drawing can continue while JavaScript is busy.

See [the implementation steps](#core-implementation), [the measurement decisions](#what-changed-after-measurement) and [the final checks](#check-the-handoff). To run a screen, follow [setup](../README.md#open-a-native-window).

## Core implementation

1. **FV-14 · Give the bridge an extension point.** A component ID such as `appkit.table@2` identifies a factory installed in the host. A numeric handle identifies one mounted view. Keep the wire schema compact with one extension kind, validated metadata, an optional binary payload and routed events. Validate the entire packet before changing any live view. Reject unknown components, incompatible payloads, invalid child relationships and attempts to change a mounted type in place. Release delegates, subscriptions and stale event targets on removal.
2. **FV-15 · Put the imperative client in `@foreign-views/appkit`.** Reuse the core tree, scheduler and binary encoder. Keep AppKit objects on the main actor and JavaScript object references on the worker. Make unmounted construction cheap. Batch commands and retain view identity across property updates. Test edits and removals headlessly, then exercise real controls in the native host. A table should answer its data source synchronously without entering JavaScript. Identify a record by its key, including after reordering.
3. **FV-16 · Test the design with Logbook.** Use an AppKit-only window, native search field, filters, table, reader and file chooser. Ship a deterministic dataset so a clean launch is useful. Support real local log files chosen by the user. Keep data local. Exercise keyboard selection, empty and error states, narrow windows, a six-figure row count and standalone packaging. No Swift code belongs in the app.
4. **FV-17 · Add hybrid composition.** Expose SwiftUI and Metal to imperative code. Embed AppKit under SwiftUI with `NSViewRepresentable` and SwiftUI under AppKit with `NSHostingView`. Each container owns its children's outer bounds. Each child owns its content, input and cleanup. Exercise a real mixed window, a SwiftUI subtree with ordered modifiers and a Metal surface that can draw without another worker commit. Check that React and Solid can use the same extension definitions.
5. **FV-18 · Make third-party components repeatable.** Use explicit, build-time module registration. Generate typed declarations for supported properties and events. Compile Swift supplied by the app or a local package. Document a reproducible path for a developer to ship a missing Apple API without changing Foreign Views. Test the error when the app and host disagree. Keep handwritten Swift available for generics, bindings and other behavior that demands synchronous native execution.

## Follow-through

- **FV-03 and FV-04** connect Inspector events and geometry to their source in both renderers, with privacy checks, and make the component catalog and diagnostics usable by people and tools.
- **FV-05 and FV-06** use deterministic time to exercise Pulse, then expand direct bindings with single-writer enforcement, cancellation and no-op tests.
- **FV-07 and FV-08** compare code generation and native row reuse against controls. Report the workload, what was measured, regressions and the adoption decision. Keep an experiment isolated when the evidence is weak. Record which accessibility checks have actually run.
- **Delivery** includes tests with their owning packages, runnable launch commands, a guide for module authors, screenshots of synthetic data, cross-renderer refresh checks and clean signed bundle launches. Ship small verified changes to `main` and repeat the full suite at the end.

## Scope

Use the existing single-window Bun process model. Support public, compiled native functionality with a typed interface. Complete automatic translation of arbitrary Swift code, arbitrary Objective-C messaging, a second display loop, and over-the-air delivery are outside this plan.

## What the first pass established

- [Logbook](appkit.md) runs plain TypeScript over AppKit. [Keyed changes](appkit.md#edit-by-key) avoid replacing a six-figure dataset for a single edit. [Text revisions](appkit.md#native-text-edits) protect in-flight typing.
- [Scope](hybrid.md) uses both hosting directions, a native Metal surface and two [app-owned components](modules.md). Generated SwiftUI slots carry distinct parts of the tree. All three adapters use the same registry.
- The [Inspector](inspector.md) ties input to the changed nodes. The [counter examples](sdk.md#run-the-same-counter) and [hot reload guide](session.md) demonstrate development with each adapter.
- [Static JSX](static-jsx.md) stays experimental. The [recycling trial](recycling.md) supports AppKit reuse, with a separate decision needed before changing Mail’s default list. Reproduce the test runs with the [verification commands](../README.md#verify-and-package).

## Second pass

1. **FV-25** covers one-shot operations. A prop describes current state. A request to reveal an item or advance a control can legitimately repeat with the same argument. Generate a typed command surface, validate every operation before applying a batch and tie each request to one live instance. Exercise ordering, rollback, disposal and mixed updates in real windows.
2. **FV-26** puts the extension boundary under load. Keep Mail’s default SwiftUI list and add an opt-in native implementation as an app module. Use one native data source for scrolling and keyboard input. Return stable message keys to the existing search and reading interface. Keep all data local and synthetic.
3. **FV-27** runs the component with both AppKit and SwiftUI parents, checks the visible cells and selected message and records latency, memory and idle activity. Document where each timer stops. Keep physical display and assistive-device claims separate from programmatic checks.

The original app module graduated into the [SDK summary list](mail-table.md). It works under both parents. Its [live comparison](mail-performance.md) found a layout failure during first attachment and confirmed the fix in 12 submission trials and 12 frame trials. All 720 expected keyboard highlights appeared. The parent choice had no resolved effect on visible highlighting in this fixture. The default Mail list remains unchanged pending hands-on assistive technology checks.

## From a demo to an independent app

Testing the Mail module exposed four practical gaps for a developer building their own app. Track them on the [roadmap](../ROADMAP.md#native-apis).

- **FV-29** removes the dependency on a development checkout. A small starter should be movable and have its own dependency manifest, source, tests, hot reload and build entry. Use local SDK source while packages are private.
- **FV-30** gives TypeScript control over menu commands. AppKit must be able to decide whether a command is available without waiting for a worker response. Preserve the responder chain for system text operations.
- **FV-31** supports controls that expect a SwiftUI binding. Keep synchronous reads and writes on the main actor. Treat delayed acknowledgements, explicit changes and the end of a view’s lifetime as distinct operations.
- **FV-32** lets an existing Swift library participate without copying its implementation into the app. Keep dependencies explicit and exercise a real build outside the repository.

All four should be usable independently. The existing demos, preflight checks and development loop must continue to work.

All four paths now have working implementations. See [starter projects](sdk.md#start-an-independent-project), [menus](appkit.md#application-menus), [synchronous SwiftUI bindings](modules.md#two-way-swiftui-bindings) and [local libraries](modules.md#reuse-a-local-swift-package).

## Native data and existing Swift apps

The next checks address three remaining limits of the design.

- **FV-33**. The initial Logbook packet carries about 7 MB for 100,000 rows. Add a paged alternative for a much larger or remote data source. Keep AppKit synchronous by serving a small local window of rows and cheap uncached placeholders. Test both kinds of table on the same records. A skip to the end should load nearby pages only.
- **FV-34**. A typed module can take several scalars, but a route, selection or chart sample is naturally a record. Use deterministic, bounded record and array declarations with Swift and TypeScript validation. Confirm a complex type can reach a third-party control, return to TypeScript and be used from both JSX renderers. Preserve the existing fast path for scalar props.
- **FV-35**. Some applications already have a SwiftUI entry point. Give those projects a way to host a TypeScript subtree while SwiftUI keeps control of scenes and menus. Start with a separately testable integration and the existing tree protocol. Keep the one-window Bun entry point available. Compare an actual mounted subtree and an interaction with their Bun-owned equivalents. If their trade-offs differ, document when to pick each one.

The existing plan's delivery boundaries still hold. These changes use bundled local code. A Swift-owned scene is an additional integration path, independent of the normal Bun window.

### Embedding choices for FV-35

Keep the FFI host as the default for a Bun application. Add a separate SwiftPM product for an existing Swift executable. The executable owns its scenes, menus and process lifetime. It can use a SwiftUI value for one TypeScript component. Each mount has a private tree, event callback and JavaScriptCore context. Bun bundles the code at build time. No second executable, localhost server or network download is needed.

- Reuse the renderer, registry, transaction validation and native controls. Input and output values use small typed JSON messages. Tree updates keep the binary format and get a synchronous acceptance result. The script runs on a serial background queue. SwiftUI never synchronously waits for the script.
- Bind the surface to the host's lifetime. A disappeared view drops events, clears timers and unmounts. A failure affects only that surface. Replacing a script starts a fresh context. Swift owns the failure UI and decides whether to retry.
- Ship local bundled code only. Document which runtime facilities the embedded script has. Verify a mixed-control panel in an independent SwiftUI executable with both JSX adapters and an imperative implementation. Test simultaneous panels, a delayed callback after removal, malformed input, handler replacement and release of retained objects.
- Compare the same UI and action through a Bun-owned window and a Swift-owned window. Separate launch from the first programmatic action, later actions and screen presentation. Record overhead, package size and limitations. These measurements guide the choice of host.

### Results for the native data and host work

[Logbook’s paged mode](appkit.md#what-changed-in-the-benchmark) visits a million rows with a cache of at most eight pages. [Tidepool](modules.md#records-and-arrays) leaves its chart samples on the native side while the selection moves. [Swatchbook](embedded.md) keeps two TypeScript editors inside an existing SwiftUI scene. AppKit, React and Solid each provide the same UI. A [separate consumer](../tools/verify-swift-consumer.ts) generated Swift bindings and verified the compiled control against both the local starter and the Swift package fetched from GitHub.

The [host comparison](embedded.md#compare-the-hosts) measured overlapping startup ranges. The bundled Swift app required much less space. Its earliest visible response varied more during launch. A separate run with a longer startup delay narrowed the difference. Keep both entry points and choose based on app ownership and required runtime APIs.

Checking the real macOS accessibility tree revealed redundant labels next to Swatchbook’s sliders. FV-36 covers native groups and how to hide purely decorative children in TypeScript while preserving the editable value and keyboard focus.

## Extending an app without changing core

Four checks cover the remaining gaps in the extension design. Track [FV-38 through FV-41](../ROADMAP.md#native-apis) together.

1. A controller must participate in native lifecycle and keyboard handling. Give a controller module a typed registration and let its owner establish real parentage. Exercise the same instance under both frameworks. Verify ordinary property edits preserve identity and rejected commits cause no lifecycle transitions.
2. A Swift service must be callable without adding a view. Declare method names and request and response shapes at build time. Use the existing registry for compatibility checks. Route promises back to the requesting surface, cap outstanding calls, and cancel work on disposal. Verify malformed requests and late results with independent hosts.
3. Combine both in an app that owns its toolbar and navigation in TypeScript. Keep document layout and selection native. Use local sample data, check a fast-changing search and confirm the packaged app still works outside the checkout.
4. Expose selected SwiftUI initializers by generating ordinary Swift from declarations. Use the compiler to check the initializer, type constraints and availability. Measure success by whether a new Apple control can be added outside the SDK with working state, actions and labels. Keep handwritten Swift available for specialized APIs.

These are local, compiled extensions. The scope still excludes downloaded code, a runtime Objective-C message bridge and a claim of automatic coverage of every SwiftUI overload.

### Results and the author experience

The [controller tests](../packages/native/Tests/ForeignViewsNativeTests/ControllerTests.swift) cover both hosting directions. [Folio](folio.md) combines a PDFKit controller with background services. The original PDF stays in Swift, while TypeScript receives six thumbnails, page metadata and search results. The [SwiftUI initializer check](../tools/verify-initializers.ts) verified native actions, bindings and labels across three renderers without an app-specific Swift view.

Two steps still depended on knowing Apple’s signatures and the SDK build process in advance.

- **FV-42** uses the Swift tools already installed on the Mac to discover public candidates. Keep the SDK’s symbol graphs local. Validate any suggested call with the installed compiler and count only verified forms. An overload can be available without every initializer on its type being representable.
- **FV-43** uses declarations from that path in a portable starter. Check its app in all three adapters, including the native controls, edits and release bundle. Keep the original minimal projects available.

### Results and the remaining direct controls

The [SDK scanner](modules.md#discover-swiftui-controls) produced the same 145 checked SwiftUI calls on SDKs 27.2 and 27.3. All 435 examples passed headless comparisons. The [reading tracker](sdk.md#try-generated-swiftui-controls) adds three controls without an app-specific Swift file. All three variants passed real window checks, retained their page during edits and launched after removing the source directory.

Building the tracker exposed two gaps. AppKit users had to write Swift for a simple missing control such as NSSlider. SwiftUI callers could name a system initializer but still needed Swift to choose a control-specific style. These three steps addressed both gaps.

1. **FV-44**. Generate a retained AppKit object with ordered setters and optional target-action. Keep identity and native tracking on the main actor. Test a real NSSlider during repeated updates, dispose it, and prove stale data cannot overwrite an edit.
2. **FV-45**. Inspect public setter names and scalar types from the local SDK. Use compiler validation to export just the properties an app requests. Leave framework objects, custom initializers, delegates and complex lifecycle in the Swift module path.
3. **FV-46**. Apply an ordered list of modifiers to a generated SwiftUI call. Keep expressions constrained to typed fields, safe literals or named styles. Check the order and contract and exercise the modified controls in the tracker.

All three paths compile with the app. No runtime selector strings, network services or distribution changes are required.

[AppKit discovery](modules.md#discover-appkit-controls) found the same 469 class and property combinations on two installed SDKs. A separate app combined four exports, accepted 68 edits and corrected the displayed value after its source directory was removed.

The [modified reading tracker](sdk.md#try-generated-swiftui-controls) uses a styled Stepper, Gauge and Toggle. A switch initially exposed separate text and an unnamed button. Grouping its accessibility children and reading the title again yielded one named control in all three renderers. [Six live checks](../tools/verify-initializers.ts) verify the switch, gauge, button state, native actions and bindings. The Swift compiler rejects unknown modifiers, unavailable styles and incompatible arguments. These checks cover selected controls. They do not certify every SwiftUI view or every assistive technology.

### Use a native type on a scalar field

The SDK scan found SwiftUI DatePicker and ColorPicker, but both need bindings to framework values. AppKit exposes equivalent properties on NSDatePicker and NSColorWell. Writing a fresh view class to convert one field loses much of the benefit of generating the rest of the control.

- **FV-47**. Let the app supply a small Swift conversion for a declared scalar. Validate input during preflight, run native conversion on the main actor and preserve the existing two-way edit sequence. A custom type should work without changing the registry or packet format.
- **FV-48**. Exercise the mechanism on both sides with Unix milliseconds for instants and 8-bit sRGB with alpha for colors. Keep the wire representation explicit. Check actual native controls, rejected inputs, type mismatches, compiler exports and adapter parity.

The [adapter contract](modules.md#convert-a-field-to-a-native-type) and [picker bindings](modules.md#bind-dates-and-colors) now cover both cases. The scan grew to 151 SwiftUI calls across 64 structs and 479 AppKit class and property pairs on both SDKs. All 453 SwiftUI examples passed a headless comparison. In [three live windows](../tools/verify-pickers.ts), an AppKit edit updated the SwiftUI controls and a SwiftUI edit reached AppKit with the same date and color.

### Measure the cost of choosing a renderer

The [benchmark plan](benchmark-plan.md) asks what a TypeScript app adds to a native window. Keep benchmark code out of the shipping host. Share the same observation code, display scale, app dimensions and source fixtures. Run packaged, optimized processes in rotating order, with the inspector and tracing off. Check results before interpreting timings.

- **FV-50** compares a small SwiftUI window and an AppKit window with the equivalent TypeScript implementations. Measure window activation, verified text and memory separately. Restrict any capture to the test process’s window. Explicitly identify setup overhead and bounds on visibility.
- **FV-51** repeats Pulse’s two edit workloads and timed playback against a handwritten SwiftUI implementation. Check the visible pattern and current step. Separate native actions, changes to the application model and sampled pixels. Record the first action and the steady distribution, including incomplete observations.

[The window trials](window-benchmarks.md) exposed three different costs. The six label implementations produced the same pixels, with an 88 MiB bundle for a Bun build. Pulse sent matching update sizes from both renderers. A pad toggle typically spent less than 0.1 ms applying the native packet while the main thread stayed busy for most of a 190 ms observation. The 125 ms timer lost a step in every TypeScript trial.

### Follow the measured costs

- **FV-52** profiles the native host during real edits. Change one part of the layout at a time in a disposable copy. Preserve the animated sequence, control semantics, keyboard focus, resizing and accessibility labels. Repeat the CPU and frame passes against the same reference. A faster headless render alone would not address the observed delay.
- **FV-53** builds the same TypeScript, React and Solid entries with [JavaScriptCore](standalone.md) for local applications that can omit Bun at runtime. Verify launches and callbacks in signed, detached projects with native modules. Measure first ink and the settled glyph mask separately in case an opening animation moves the text between samples.
- **FV-54** changes the [clock](../packages/core/src/clock.ts) to schedule each tick relative to the previous deadline. Check fractional periods and delayed callbacks in deterministic tests. Measure actual writes against Play and check when each cursor step becomes visible. Separate the timer change from any layout change.
- **FV-55** takes the local [AppKit scan](modules.md#discover-appkit-controls) into an offline editor. Keep one selection validator for the CLI and the browser. Require a local Swift check for multi-property combinations. Compare the page with CLI output, compile the code shown in every tab, then use four exported controls in a separate app.
- **FV-56** extends the runtime comparison beyond one label. Run the same Pulse screens under JavaScriptCore, verify the application model and visible results, and measure sustained activity with recording off. Keep instrumentation opt-in. Use the visible and CPU measurements to compare the runtimes.

## What changed after measurement

- The [deadline-based clock](window-benchmarks.md#keeping-time) restored the missing last beat in each TypeScript trial. [Letting AppKit schedule display work](window-benchmarks.md#let-appkit-schedule-the-display) and grouping SwiftUI insets cut typical main-thread CPU time per pad edit by 72% in both adapters. The [window tests](../tools/verify-loop.ts) cover the new loop and Quit under both runtimes.
- The [standalone builder](standalone.md) can omit Bun at runtime. That saved about 84 MiB per app in the [small label comparison](window-benchmarks.md#the-same-source-on-bun-and-javascriptcore). The [larger Pulse study](window-benchmarks.md#sustained-interaction-on-both-runtimes) could not distinguish the runtimes on visible response. The handwritten SwiftUI app still showed earlier motion. Bun remains the default for apps that rely on Bun or Node APIs. Choose JavaScriptCore for a local app whose native capabilities and resources are linked at build time.
- The [AppKit editor](modules.md#discover-appkit-controls) and [SwiftUI catalog](modules.md#discover-swiftui-controls) generate TypeScript and JSX. Both use the SDK on the developer’s Mac. The catalog counts describe tested API forms. Use [compiled modules](modules.md#build-a-new-module) to add missing behavior.

## Check the handoff

FV-57 covers a [separate Swift consumer](../tools/verify-swift-consumer.ts) using vendored source outside a Git checkout. The optional network check verifies a specific public revision. FV-58 covers [system Quit](architecture.md#what-happens-on-quit) as well as a window close. FV-59 uses the same [segmented control](appkit.md#change-a-segmented-control) from every adapter and checks that a queued click is discarded when its labels change.

The [counter test](architecture.md#a-button-press-in-bytes) follows all ten presses in native windows for the three TypeScript adapters. Use [the verification commands](../README.md#verify-and-package) for the project checks, [runtime compatibility](standalone.md#choose-a-runtime) for release requirements and [the roadmap](../ROADMAP.md#shipped) for tests tied to each step.
