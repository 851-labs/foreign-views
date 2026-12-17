import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function SolidGuide() {
  return (
    <article id="solid">
      <h1>Solid</h1>
      <p>Connect a signal to a native control. Import reactive primitives from <code>solid-js</code> and SwiftUI components from <GuideLink id="api-packages-swiftui-solid"><code>@foreign-views/swiftui/solid</code></GuideLink>.</p>

      <h2 id="counter-solid">Compile Solid JSX</h2>
      <p>The <GuideLink id="starter-solid">Solid starter</GuideLink> selects the native JSX compiler on the first line of <code>src/App.tsx</code>. To try a standalone component, save <code>SolidCounter.tsx</code> at the root of the <GuideLink id="setup">SDK checkout</GuideLink> (<code>foreign-views/</code>) and run the command there.</p>
      <Snippet file="SolidCounter.tsx">{`/** @jsxImportSource @foreign-views/solid */
import { createSignal } from "solid-js";
import { Button, Text, VStack } from "@foreign-views/swiftui/solid";

export const windowOptions = {
  title: "Counter · Solid", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count()}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev --solid SolidCounter.tsx`}</Snippet>
      <h3 id="solid-imports">Select the JSX renderer</h3>
      <p>The runner recognizes <code>@jsxImportSource @foreign-views/solid</code> or <code>@jsxImportSource solid-js</code> at the top of the entry. With either directive, <code>--solid</code> is optional. The <code>pulse-solid</code> demo selects Solid automatically.</p>
      <p>The <GuideLink id="api-packages-solid-compiler">compiler</GuideLink> loads Solid’s client runtime and targets native controls. Use capitalized components such as <GuideLink id="api-components-button"><code>Button</code></GuideLink>. Raw HTML tags are unsupported.</p>

      <p>Keep <GuideLink id="api-packages-solid"><code>@foreign-views/solid</code></GuideLink> in the directive even when you mix <GuideLink id="native-toolkits">native toolkits</GuideLink>. For instance, the <GuideLink id="library-code">Library example</GuideLink> imports <code>Sidebar</code> from <GuideLink id="api-packages-appkit-solid"><code>@foreign-views/appkit/solid</code></GuideLink> and <code>Text</code> from <code>@foreign-views/swiftui/solid</code>. The same renderer connects both to your signals.</p>

      <h2 id="solid-signal">Read the signal inside JSX</h2>
      <p>Press <strong>Add one</strong>. The setter increments the signal. Solid tracks the call to <code>count()</code> inside <code>Text</code> and updates the label to <strong>1</strong> without rerunning the component function.</p>
      <p>If the number stays at <strong>0</strong>, look for a read like <code>const value = count()</code> in the component body. It captures the initial number during setup. Move the read into JSX or call a function that reads the signal there.</p>
      <p>For a collection, use <code>For</code> to track items by object identity. For a large dataset, use a <GuideLink id="row-state">windowed list</GuideLink> with stable row IDs.</p>

      <h2 id="solid-effects">Clean up a reactive effect</h2>
      <p>Open <GuideLink id="pulse-solid">Pulse Solid</GuideLink> and press <strong>Play</strong>. Each pad reads its own store entry. A selector tracks which step is active. Drag the Tempo slider and the playhead changes speed.</p>
      <p>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse-solid/src/App.tsx#L23-L34">Pulse’s <code>createEffect</code></a>, reading <code>playing()</code> and then <code>tempo()</code> while playing establishes the dependencies. The effect passes the timer’s cancellation function to <code>onCleanup</code>. Solid cancels the old timer before the effect runs again or when the component unmounts.</p>
      <p><GuideLink id="testing-solid">Test the updates without a window</GuideLink> or compare the effect with <GuideLink id="pulse">Pulse in React</GuideLink>.</p>

      <h2 id="solid-refresh">Keep state across edits</h2>
      <p>Use <code>createSignal</code> for ordinary state. <GuideLink id="refresh">Fast Refresh</GuideLink> can keep a named component’s signals across JSX-only edits. Changing its setup logic, dependencies or root identity can remount it.</p>
      <p>The starter uses <GuideLink id="api-packages-solid--createHotSignal"><code>createHotSignal</code></GuideLink> to recover a value by key after a development remount. Try <GuideLink id="draft-solid">restoring a draft</GuideLink>. Recreate subscriptions on mount and save any data that should survive an app restart separately.</p>
    </article>
  );
}
