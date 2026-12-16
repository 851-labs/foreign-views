# Foreign Views roadmap

[Up next](#up-next) · [Planned](#planned) · [Experiments](#experiments) · [Shipped](#shipped)

Start with one keystroke in Mail. We want to keep unchanged rows on screen, measure how quickly the window responds and explain each update in the Inspector.

Open items are grouped by priority. Each has a stable ID, a rough size and a way to verify the result.

## Up next

**P0** · Start with [FV-01](#fv-01). The benchmark and Inspector work can proceed independently.

- [ ] <a name="fv-01"></a>**FV-01 · Keep Mail rows mounted during search** (small)\
  Separate [list identity](apps/mail/Mailboxes.tsx) from scroll position. Add [regression tests](tests/mail.test.tsx) for unchanged results, a narrower search and an edit after scrolling. At the top of the synced inbox, `wor` → `work` should retain all 64 mounted rows and send zero update bytes. Decide explicitly when to return to the top. [See the baseline](#mail-search-baseline).
- [ ] <a name="fv-02"></a>**FV-02 · Measure scrolling and keyboard response in a native Mail window** (medium)\
  Extend the [benchmarks](docs/performance.md) with a repeatable fast scroll and keyboard navigation. Check for missing rows, including partial rows, and keep the selected message visible. Report latency for the first keypress, median and p95 for subsequent presses, and missed frame deadlines at the measured refresh rate. Separate bridge time from the estimate of when the display updates.
- [ ] <a name="fv-03"></a>**FV-03 · Explain an update in the Inspector** (medium)\
  From a point in the window or a node ID, show the mounted view, its bounds and the originating TSX file and line in both renderers. Connect an input to changed props, remounts and packet size. Verify with a deliberate list key change. Preserve the [Inspector’s opt-in controls and redaction](docs/inspector.md).

## Planned

**P1** · Make SDK behavior easier to discover, test and control.

- [ ] <a name="fv-04"></a>**FV-04 · Describe components and diagnose invalid props** (small)\
  Generate human-readable and JSON descriptions from the [component definitions](packages/core/components.ts) and [schema](packages/core/schema.ts). A lookup for `Button` should show accepted props, handlers and a working example. A development build should suggest `onPress` for an unsupported `onClick`.
- [ ] <a name="fv-05"></a>**FV-05 · Replay interactions with a controllable clock** (medium)\
  Run the same [Pulse test](tests/parity.test.ts) in React and Solid without real waits. At 120 BPM, start on step 16, stay there for 124 ms, wrap to step 1 after one more millisecond and hold steady while paused. Keep live window checks for native behavior.
- [ ] <a name="fv-06"></a>**FV-06 · Extend direct bindings beyond text** (medium)\
  Start with `disabled`, `selected` and `opacity`. In each renderer, verify that changing a [binding](docs/bindings.md) patches only its target property, repeated values produce no packet, competing writers are rejected and unmounting releases subscriptions.

## Experiments

**P2** · Measure the benefit before adopting either change.

- [ ] <a name="fv-07"></a>**FV-07 · Try compiling static JSX subtrees** (large)\
  Compare mount and update costs for the same [Pulse screen](docs/comparison.md) with and without the optimization. Check output, event handlers and hot reload in both renderers. Record whether the savings justify the compiler complexity.
- [ ] <a name="fv-08"></a>**FV-08 · Evaluate native row recycling** (large)\
  Use [FV-02](#fv-02) to measure whether reusing native views for different messages improves scrolling after [FV-01](#fv-01). Check focus, selection, VoiceOver and Switch Control. An old callback must never act on the new message. Keep the existing path if the benefit is negligible or accessibility regresses.

## Mail search baseline

At [`3fa98be`](https://github.com/851-labs/foreign-views/commit/3fa98bed9df432e344e6c3f6effbaad05b8ec781), the [test harness](tests/harness.ts) loaded the mock inbox with **Finish downloading messages** and dispatched each edit at the top of the list. The experiment removed only the search query from the list key.

| Search edit | Matches | Baseline outbound bytes | Experimental outbound bytes |
| --- | ---: | ---: | ---: |
| `wor` → `work` | 145 → 145 | 56,167 | 0 |
| `nin` → `nina` | 72 → 24 | 20,952 | 2,748 |

Both versions produced the same host content at the top. Starting at row index 64, the first edit reset the original range to 0 and preserved 64 in the experiment. These headless measurements cover outbound packets only. FV-02 covers the live window.

## Shipped

- [x] [Shared core and binary updates](docs/architecture.md) with React and Solid adapters, event-driven scheduling and a SwiftUI host.
- [x] [Pulse in both renderers](docs/comparison.md) with parity tests and a comparison benchmark.
- [x] [Direct text bindings](docs/bindings.md), [native animations and Metal interactions](docs/metal.md), and [hybrid SwiftUI and WebKit views](examples/hybrid.ts).
- [x] [Hot reload with opt-in state restoration](docs/session.md) and a [live Inspector](docs/inspector.md).
- [x] [Mail, Siri, Lumen, Relay, Pulse and Inspector demos](README.md#try-the-apps), [SDK guides](docs/sdk.md) and [standalone app builds](README.md#verify-and-package).
