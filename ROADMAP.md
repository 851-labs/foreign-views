# Foreign Views roadmap

[Up next](#up-next) · [Planned](#planned) · [Experiments](#experiments) · [Shipped](#shipped) · [Benchmark plan](docs/benchmark-plan.md) · [Native implementation plan](docs/native-plan.md)

Open items are grouped by priority. Each has a stable ID, a rough size and a way to verify the result.

## Up next


**P0** · Trace a native interaction back to its source in React or Solid.

- [ ] <a name="fv-03"></a>**FV-03 · Explain an update in the Inspector** (medium) · **In progress**\
  From a point in the window or a node ID, show the mounted view, its bounds and the originating TSX file and line in both renderers. Connect an input to changed props, remounts and packet size. Verify with a deliberate list key change. Preserve the [Inspector’s opt-in controls and redaction](docs/inspector.md).

## Planned

**P1** · Make SDK behavior easier to discover, test and control.

- [ ] <a name="fv-04"></a>**FV-04 · Describe components and diagnose invalid props** (small)\
  Generate human-readable and JSON descriptions from the [component definitions](packages/core/components.ts) and [schema](packages/core/schema.ts). A lookup for `Button` should show accepted props, handlers and a working example. A development build should suggest `onPress` for an unsupported `onClick`.
- [ ] <a name="fv-05"></a>**FV-05 · Replay interactions with a controllable clock** (medium)\
  Run the same [Pulse test](apps/pulse/tests/parity.test.ts) in React and Solid without real waits. At 120 BPM, start on step 16, stay there for 124 ms, wrap to step 1 after one more millisecond and hold steady while paused. Keep live window checks for native behavior.
- [ ] <a name="fv-06"></a>**FV-06 · Extend direct bindings beyond text** (medium)\
  Start with `disabled`, `selected` and `opacity`. In each renderer, verify that changing a [binding](docs/bindings.md) patches only its target property, repeated values produce no packet, competing writers are rejected and unmounting releases subscriptions.

## Experiments

**P2** · Measure the benefit before adopting either change.

- [ ] <a name="fv-07"></a>**FV-07 · Try compiling static JSX subtrees** (large)\
  Compare mount and update costs for the same [Pulse screen](docs/comparison.md) with and without the optimization. Check output, event handlers and hot reload in both renderers. Record whether the savings justify the compiler complexity.
- [ ] <a name="fv-08"></a>**FV-08 · Evaluate native row recycling** (large)\
  Compare scrolling with and without native view reuse for different messages under the same workload. Check focus, selection, VoiceOver and Switch Control. An old callback must never act on the new message. Keep the existing path if the benefit is negligible or accessibility regresses.

## Shipped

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
