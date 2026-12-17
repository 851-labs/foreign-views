import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Testing() {
  return (
    <article id="testing">
      <h1>State &amp; testing</h1>
      <p>At 120 BPM, Pulse should stay on step 16 for 124 milliseconds and wrap to step 1 a millisecond later. Test that boundary without opening a window or waiting on a timer.</p>

      <h2 id="testing-state">Check a pad press in both renderers</h2>
      <p><strong>In the <GuideLink id="setup">SDK checkout</GuideLink></strong>, run the existing tests for <GuideLink id="pulse">Pulse</GuideLink> and <GuideLink id="pulse-solid">Pulse Solid</GuideLink>. Keep this terminal in <code>foreign-views/</code> for the examples below. For a generated counter, use <GuideLink id="api-cli-project--check"><code>bun run check</code></GuideLink> in your project.</p>
      <Snippet>{`bun test ./apps/pulse/tests`}</Snippet>
      <p>Pressing <strong>Coral step 1</strong> turns off a pad and changes the count from 24 to 23. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/tests/parity.test.ts">parity tests</a> make the same edit in both renderers. They compare the resulting trees and packet sizes and check that each renderer keeps its mounted node IDs.</p>
      <dl>
        <dt><a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/src/App.tsx">React hooks</a></dt>
        <dd><code>useState</code> holds the pattern. The updater replaces the edited row and keeps the others. React runs the parent again to compute the count. Each memoized pad receives a stable handler so pads with unchanged props can skip rendering.</dd>
        <dt><a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse-solid/src/App.tsx">Solid signals and stores</a></dt>
        <dd><code>setRows(row, "pads", column, on =&gt; !on)</code> changes one store entry. The pad and count read that entry and update. A separate signal tracks the playhead. <code>createSelector(step)</code> lets a column subscribe to whether it is current.</dd>
        <dt>Direct bindings</dt>
        <dd>When a value only changes a property, such as the text on a step counter, bind that property to a <GuideLink id="api-packages-core--signal">core signal</GuideLink>. This skips a component render. Keep the pattern in framework state when other views need to derive their contents from it.</dd>
      </dl>
      <p>Solid Pulse also gives its tempo the development key <code>pulse/tempo</code>. To keep a value through a remount, use a unique <GuideLink id="hot-state">hot state key</GuideLink> and bump its version when the saved shape changes. A fresh launch starts with the initial value. Run <code>bun test ./packages/core/tests/session.test.ts</code> to see how duplicate keys and version changes affect restoration.</p>

      <h2 id="testing-clock">Advance the React playhead by one step</h2>
      <p>Save this test as <code>Pulse.test.tsx</code> in the checkout root. Import the clock from the same renderer as <GuideLink id="api-packages-react-testing--mount"><code>mount</code></GuideLink> so each tick flushes that renderer’s work. The test sends input to controls by label and reads the properties sent to the in-memory host.</p>
      <Snippet file="Pulse.test.tsx">{`import { expect, test } from "bun:test";
import { createTestClock, mount } from "@foreign-views/react/testing";
import Pulse from "./apps/pulse/src/App";

test("wrap once, then stop the timer", () => {
  const clock = createTestClock();
  const app = mount(<Pulse clock={clock} />);
  try {
    app.send("Tempo", "slider", 120);
    app.send("Jump to step 16", "press");
    app.send("Play", "press");
    const before = app.packets.length;

    clock.advanceBy(124);
    expect(app.packets).toHaveLength(before);
    expect(app.control("Jump to step 16").sent.selected).toBe(true);

    clock.advanceBy(1);
    expect(app.packets).toHaveLength(before + 1);
    expect(app.control("Jump to step 1").sent.selected).toBe(true);

    app.send("Pause", "press");
    expect(clock.pending).toBe(0);
    app.send("Play", "press");
    expect(clock.pending).toBe(1);
    expect(app.errors).toEqual([]);
  } finally {
    app.unmount();
  }
  expect(clock.pending).toBe(0);
});`}</Snippet>
      <Snippet>{`bun test ./Pulse.test.tsx`}</Snippet>
      <p>One beat takes 60,000 ÷ 120 milliseconds. With four steps per beat, each step lasts 125 ms. Change the tempo to 60 and advance by 249 ms, then 1 ms. The test should still pass. The final press deliberately leaves playback running so the last assertion checks disposal.</p>
      <p>In the app, <code>clock.every</code> returns a cancellation function. <GuideLink id="react">React</GuideLink> returns it from <code>useEffect</code>. <GuideLink id="solid">Solid</GuideLink> passes it to <code>onCleanup</code>. Both stop the old interval before changing tempo or pausing. For one callback use <code>clock.after</code>.</p>
      <p>The test clock starts at zero and runs each due callback in order. <code>advanceTo(125)</code> sets an absolute deadline. <code>advanceBy(125)</code> moves forward from now. Only injected work follows this clock. Real timers, promises and Swift animations run independently. A late <code>systemClock</code> tick skips missed beats.</p>

      <h2 id="testing-solid">Replay a batch in Solid</h2>
      <p>Save <code>PulseSolid.test.ts</code> in the checkout root. Use <GuideLink id="api-packages-solid-compiler--compileSolid"><code>compileSolid</code></GuideLink> to transform the Solid TSX entry. Pass a factory to <code>mount</code> so the renderer owns the component’s subscriptions. Send two changes to the same slider followed by a press in one batch.</p>
      <Snippet file="PulseSolid.test.ts">{`import { expect, test } from "bun:test";
import { event } from "@foreign-views/core/testing";
import { createComponent } from "@foreign-views/solid";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount } from "@foreign-views/solid/testing";

const { app: Pulse } = await compileSolid(
  import.meta.dir + "/apps/pulse-solid/src/App.tsx"
);

test("publish the latest tempo before clearing the pads", () => {
  const app = mount(() => createComponent(Pulse.default, {}));
  try {
    const tempo = app.control("Tempo");
    const before = app.packets.length;
    app.dispatch([
      event(tempo, "slider", 120),
      event(tempo, "slider", 148),
      event(app.control("Clear"), "press"),
    ]);
    expect(tempo.sent.value).toBe(148);
    expect(app.labels()).toContain("0 active pads");
    expect(app.packets).toHaveLength(before + 2);
    expect(app.errors).toEqual([]);
  } finally {
    app.unmount();
  }
});`}</Snippet>
      <Snippet>{`bun test ./PulseSolid.test.ts`}</Snippet>
      <p>The slider changes share one update. The press flushes the latest tempo first, then clearing the pads produces the second packet. Use separate calls to <code>app.send</code> when you need to observe each intermediate value.</p>

      <h2 id="testing-bindings">Test a direct binding and a late press</h2>
      <p>Imagine replacing a Next button with a readout while a press is still queued. Save this test as <code>Step.test.tsx</code> in the checkout root. Keep the old button handle so the test can deliver that exact press after removal.</p>
      <Snippet file="Step.test.tsx">{`import { expect, test } from "bun:test";
import { batchBindings, signal } from "@foreign-views/core";
import { Button, Text } from "@foreign-views/swiftui/react";
import { mount } from "@foreign-views/react/testing";

test("ignore a removed button and publish the final step", () => {
  const step = signal(1);
  const app = mount(<Button label="Next" onPress={() => step.set(2)} />);
  try {
    const oldButton = app.control("Next");
    app.render(<Text bind={step} />);
    const before = app.packets.length;

    app.send(oldButton, "press");
    expect(step.get()).toBe(1);
    expect(app.packets).toHaveLength(before);

    batchBindings(() => {
      step.set(2);
      step.set(3);
    });
    expect(app.labels()).toEqual(["3"]);
    expect(app.packets).toHaveLength(before + 1);
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    expect(app.errors).toEqual([]);
  } finally {
    app.unmount();
  }
});`}</Snippet>
      <Snippet>{`bun test ./Step.test.tsx`}</Snippet>
      <p>The old ID no longer has a handler. A fresh lookup by label would fail before dispatch. The two writes then produce one command that changes only the text. Use <code>step.map(n =&gt; "Step " + n)</code> for a formatted binding and expect <strong>Step 3</strong>. Leave the bound Text’s children empty.</p>

      <h2 id="testing-stale">Reject stale edits and cancel requests</h2>
      <p>A view can stay mounted while the data behind it changes. Test that case separately from a removed button.</p>
      <ol>
        <li>Capture the table revision, change the search results and send a Trash action with the old revision. The <GuideLink id="mail">Mail demo</GuideLink> keeps the table alive and ignores the action. A selection with the current revision still works.</li>
        <li>For a <GuideLink id="module-services">Swift service</GuideLink>, give each request its own <code>AbortController</code>. Pass <code>{`{ signal: controller.signal }`}</code> as the options argument and call <code>controller.abort()</code> when replacing the query or leaving the view. Check for <code>AbortError</code> on default cancellation. Guard the result against a newer query too, since the first request may already have finished.</li>
      </ol>
      <Snippet>{`bun test ./apps/mail/tests/table.test.tsx ./packages/core/tests/services.test.ts`}</Snippet>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/services.test.ts">service tests</a> inject replies out of order and check that a late reply cannot resolve a newer call. Headless mounting alone supplies no Swift service host.</p>

      <h2 id="testing-native">Check native hit testing and geometry</h2>
      <p>A headless assertion proves what the renderer sent. The <GuideLink id="api-packages-core-testing--snapshot"><code>snapshot</code> helper</GuideLink> records the tree, props and event names without renderer-specific IDs. To check the controls macOS actually mounted, run the Inspector suite in the checkout. It uses offscreen windows on a Mac with a graphics session.</p>
      <Snippet>{`bun run check inspector`}</Snippet>
      <p>For an interactive diagnosis, <GuideLink id="inspect-trace">trace a pad press</GuideLink> with the Inspector. Match the event’s ID to the changed <code>selected</code> property. If a test fails before dispatch, check <GuideLink id="fix-input">control names and test roots</GuideLink>.</p>

      <h2 id="snapshots">Save a window snapshot</h2>
      <p>From the checkout, run the <GuideLink id="api-cli-checkout--snapshot">snapshot command</GuideLink> once per renderer. Each run opens a fresh development host offscreen, saves its window content as a PNG and closes it. Your current app keeps focus.</p>
      <Snippet>{`bun run snapshot pulse
bun run snapshot pulse-solid`}</Snippet>
      <p>Compare <code>.build/snapshots/pulse.png</code> and <code>.build/snapshots/pulse-solid.png</code>. Look for the same active pads, column widths and baseline at 108 BPM. Pass a PNG path after the target to choose a different location.</p>
      <Snippet>{`bun run snapshot pulse .build/snapshots/first-pattern.png`}</Snippet>
      <p>Previews can include native controls, Metal surfaces, WebKit views and PDF pages. For late content, set <code>FOREIGN_VIEWS_SNAPSHOT_DELAY=3</code> to wait three seconds after the first successful native commit. Use <GuideLink id="export">MetalView capture</GuideLink> for just the artwork.</p>
      <p>Offscreen previews omit the title bar and shadows. Glass can look different. Only on a dedicated display, use <code>FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run snapshot pulse</code> for a composited screenshot. This brings the app to the foreground.</p>

      <h2 id="checks">Choose a local check</h2>
      <p><strong>In your project</strong>, <GuideLink id="api-cli-project--check"><code>bun run check</code></GuideLink> type-checks your code and runs the generated tests. The starter mounts your view in memory using the testing entry point for <GuideLink id="api-packages-appkit-testing">AppKit</GuideLink>, <GuideLink id="api-packages-react-testing">React</GuideLink> or <GuideLink id="api-packages-solid-testing">Solid</GuideLink>.</p>
      <p><strong>In the SDK checkout</strong>, choose the smallest check that exercises your change. Use <GuideLink id="api-cli-checks">Local verification commands</GuideLink> or <code>bun run check --list</code> to find a specific suite.</p>
      <ul>
        <li>For one renderer, try <code>bun test ./packages/solid/tests</code>. Use <code>bun run test</code> for the package, app and tool tests.</li>
        <li>For <GuideLink id="refresh-restart">Fast Refresh</GuideLink>, choose <code>bun run check appkit-refresh</code>, <code>bun run check refresh</code> or <code>bun run check solid-refresh</code>.</li>
        <li>For package line coverage, run <GuideLink id="api-cli-checks--check-coverage"><code>bun run check coverage</code></GuideLink>. Every executable TypeScript and Swift package line must run. Add <code>--ts</code> for TypeScript alone.</li>
        <li>For <GuideLink id="shipping-build">signed apps</GuideLink>, <code>bun run check bundles</code> checks signatures, licenses and launches outside the checkout.</li>
        <li>For the full local check, run <code>bun run check</code>. It includes coverage, generated types, TypeScript, offscreen GPU frames and signed app size checks.</li>
      </ul>
    </article>
  );
}
