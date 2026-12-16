# TypeScript as a macOS application language

Build the first app with just TypeScript and AppKit. The same components should also work in React and Solid. [Roadmap](../ROADMAP.md) tracks acceptance and links to verification.

## Vertical slices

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
