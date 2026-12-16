# Foreign Views roadmap

[Native APIs](#native-apis) · [Shipped](#shipped) · [Benchmark plan](docs/benchmark-plan.md) · [Native implementation plan](docs/native-plan.md)

## Native APIs

- [ ] <a name="fv-23"></a>**FV-23 · Give native modules named content slots** (large) · **In progress**\
  Generate typed slots for a SwiftUI component with separately placed content. Exercise the same extension from TypeScript, React and Solid and reject missing, duplicate and unknown slots.
- [ ] <a name="fv-24"></a>**FV-24 · Make the native APIs discoverable and verify standalone delivery** (medium)\
  Update offline docs, check navigation, links and code examples, and verify all app signatures and launches in isolation.

## Shipped

- [x] <a name="fv-22"></a>**FV-22 · Preserve native edits while the worker catches up**. [Native text edits](docs/appkit.md#native-text-edits) carry a revision through [all three adapters](packages/appkit/tests/text.test.tsx). [AppKit tests](native/Tests/ForeignViewsNativeTests/TextSessionTests.swift) simulate delayed writes, selection across emoji and Japanese marked text.
- [x] <a name="fv-21"></a>**FV-21 · Reload plain TypeScript in the same AppKit window**. [AppKit hot reload](docs/session.md#plain-typescript-and-appkit) keeps the window alive. [Live tests](tools/verify-appkit-refresh.ts) cover code, assets, errors, cleanup and Scope’s Metal shader. [Logbook](apps/logbook/tests/App.test.ts) retains a mock log and discards late file reads.
- [x] <a name="fv-20"></a>**FV-20 · Edit AppKit rows by stable key**. [Keyed updates](docs/appkit.md#edit-by-key) have [identical packets](packages/appkit/tests/adapters.test.tsx) in all three adapters. The [native benchmark](benchmarks/edits.swift) checked selection, rollback and an untouched cell. Edits stayed at or below 291 bytes at 100,000 rows.
- [x] <a name="fv-08"></a>**FV-08 · Evaluate native row recycling**. [Ten native runs](docs/recycling.md) measured keyboard input, layout and cell reuse. The table follows a visible selection through a reorder. Mail keeps its current list pending hands-on VoiceOver and Switch Control checks.
- [x] <a name="fv-07"></a>**FV-07 · Try compiling static JSX subtrees**. [Pulse results](docs/static-jsx.md) cover both renderers, 94 inputs, four live edits and 21 paired rounds. Keep the compiler isolated. The small savings did not reduce wire traffic.
- [x] <a name="fv-19"></a>**FV-19 · Link native benchmark fixtures to the complete host**. [Swift benchmarks](benchmarks/native.ts) build an isolated, optimized copy of the complete host. The [bridge check](benchmarks/run.tsx) confirms a 23-byte patch for 1 through 10,000 rows.
- [x] <a name="fv-06"></a>**FV-06 · Extend direct bindings beyond text**. [Control bindings](docs/bindings.md#bind-a-control) update disabled, selected and opacity directly. [Tests](packages/core/tests/property-bindings.test.tsx) verify per-property packets, ownership, errors and cleanup. [AppKit](packages/appkit/tests/views.test.ts) supports layout bindings.
- [x] <a name="fv-05"></a>**FV-05 · Replay interactions with a controllable clock**. A [controllable test clock](docs/sdk.md#replay-time) drives [the same playback sequence](apps/pulse/tests/parity.test.ts) in React and Solid, including the 124/125 ms boundary. [Real windows](tools/verify-inspector.ts) exercise the system intervals.
- [x] <a name="fv-04"></a>**FV-04 · Describe components and diagnose invalid props**. [Component lookup](docs/sdk.md#look-up-a-component) includes handlers, examples and wire types. [Catalog tests](packages/core/tests/describe.test.ts) mount every example in React and Solid and check development diagnostics.
- [x] <a name="fv-03"></a>**FV-03 · Explain an update in the Inspector**. [Inspector](docs/inspector.md#explain-an-update) resolves window points to native views and opt-in TSX locations. [Live checks](tools/verify-inspector.ts) trace a pad press, a keyed reorder and a replacement in React and Solid.
- [x] <a name="fv-18"></a>**FV-18 · Generate bindings for app-owned modules**. [The module guide](docs/modules.md) builds an app from local Swift sources and generated TypeScript. [Live checks](tools/verify-modules.ts) link multiple modules, verify React and Solid events and reject an incompatible host.
- [x] <a name="fv-14"></a>**FV-14 · Register native components and retain view instances**. [Native factories](native/Sources/ForeignViewsNative/Registry.swift) support versioned SwiftUI and AppKit views. [Packet tests](native/Tests/ForeignViewsNativeTests/PacketTests.swift) exercise rollback and lifecycle. [Scope](apps/scope/native) adds real external controls.
- [x] <a name="fv-17"></a>**FV-17 · Compose SwiftUI, AppKit and Metal**. [Scope](docs/hybrid.md) combines both hosting directions and a native Metal loop. [Live checks](tools/verify-native.ts) cover both roots. [Table parity](packages/appkit/tests/adapters.test.tsx) covers all three TypeScript entry points.
- [x] <a name="fv-16"></a>**FV-16 · Ship Logbook**. [Logbook](docs/appkit.md) runs entirely from TypeScript against AppKit. [Tests](apps/logbook/tests/App.test.ts) cover local files, invalid input, concurrent loads and a 100,000-row search.
- [x] <a name="fv-15"></a>**FV-15 · Expose AppKit directly from TypeScript**. [TypeScript views](packages/appkit) use AppKit controls and a reusable table. [Native tests](native/Tests/ForeignViewsNativeTests/AppKitTests.swift) cover keyboard navigation, bounds and identity. [Worker tests](packages/appkit/tests/views.test.ts) cover batching and stale events.
- [x] <a name="fv-13"></a>**FV-13 · Share test utilities across renderers**. [Core](packages/core/testing.ts) dispatches input and records update packets for [React and Solid tests](docs/sdk.md#test-a-view-without-a-window). The [renderer isolation test](packages/core/tests/testing.test.tsx) verifies that inputs reach the correct root.
- [x] <a name="fv-12"></a>**FV-12 · License Foreign Views under MIT**. All workspace manifests declare [MIT](LICENSE). The [bundle check](tools/verify-bundles.ts) verifies the license in each signed app.
- [x] <a name="fv-11"></a>**FV-11 · Keep runnable demos in apps and snippets in the guides**. The [React and Solid counters](docs/sdk.md#run-the-same-counter) live in the docs. [Waveform](apps/waveform) has its own [tests](apps/waveform/tests/App.test.tsx) and standalone build.
- [x] <a name="fv-10"></a>**FV-10 · Remove the old UI and SDK entry points**. Use the [scoped packages](README.md#how-the-packages-fit-together) directly. [Waveform](apps/waveform/App.tsx) uses the React adapter directly.
- [x] <a name="fv-09"></a>**FV-09 · Colocate package and app tests**. [Core checks](packages/core/tests), [session tests](docs/session.md) and [Pulse parity tests](apps/pulse/tests/parity.test.ts) run with their owners. See [test commands](README.md#verify-and-package).
- [x] [Shared core and binary updates](docs/architecture.md) with React and Solid adapters, event-driven scheduling and a SwiftUI host.
- [x] [Pulse in both renderers](docs/comparison.md) with parity tests and a comparison benchmark.
- [x] [Direct text bindings](docs/bindings.md), [native animations and Metal interactions](docs/metal.md), and [hybrid SwiftUI and WebKit views](apps/waveform/App.tsx).
- [x] [Hot reload with opt-in state restoration](docs/session.md) and a [live Inspector](docs/inspector.md).
- [x] [Mail, Siri, Lumen, Relay, Pulse, Waveform and Inspector demos](README.md#try-the-apps), [SDK guides](docs/sdk.md) and [standalone app builds](README.md#verify-and-package).
