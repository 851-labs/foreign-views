import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function ReactGuide() {
  return (
    <article id="react">
      <h1>React</h1>
      <p>Use React hooks to drive native controls. Import hooks from <code>react</code> and SwiftUI components from <GuideLink id="api-packages-swiftui-react"><code>@foreign-views/swiftui/react</code></GuideLink>.</p>

      <h2 id="counter-react">Render a native button</h2>
      <p>In the <GuideLink id="starter-react">React starter</GuideLink>, the development runner loads <code>src/App.tsx</code>. To try a standalone component, save <code>Counter.tsx</code> at the root of the <GuideLink id="setup">SDK checkout</GuideLink> (<code>foreign-views/</code>) and run the command there.</p>
      <Snippet file="Counter.tsx">{`import { useState } from "react";
import { Button, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Counter.tsx`}</Snippet>
      <p>The development runner defaults to React for <code>.tsx</code> entries. It reads <GuideLink id="window-options"><code>windowOptions</code></GuideLink> at launch and renders the default export. Use <GuideLink id="api-components-button"><code>Button</code></GuideLink> and <code>onPress</code> for native input. There’s no DOM in this window.</p>

      <h3 id="react-imports">Where the imports come from</h3>
      <p>SwiftUI lays out the button and label in a native <code>VStack</code>. React owns the count. The runner uses <GuideLink id="api-packages-react"><code>@foreign-views/react</code></GuideLink> to mount the component and apply changes. Import that renderer directly when you need <GuideLink id="run-app"><code>runApp</code></GuideLink> or <GuideLink id="react-refresh"><code>useHotState</code></GuideLink>.</p>
      <p>To add a <GuideLink id="window-toolbar">window toolbar</GuideLink>, import <code>Toolbar</code> from <GuideLink id="api-packages-appkit-react"><code>@foreign-views/appkit/react</code></GuideLink>. You can mix <GuideLink id="native-toolkits">native toolkits</GuideLink> in the same component.</p>

      <h2 id="react-update">Follow a state update</h2>
      <p>Press <strong>Add one</strong>. React passes the previous count to the updater and renders <code>Counter</code> again with <code>count</code> equal to <strong>1</strong>. The reconciler matches the views by type and position. Only the <GuideLink id="button-event">changed label</GuideLink> needs a native update.</p>
      <p>When mapping a collection, give each child a stable <code>key</code> from the data. If a row moves, React can keep its state. If the row can scroll out of a <GuideLink id="row-state">windowed list</GuideLink>, store its selection in the parent by ID.</p>

      <h2 id="react-effects">Stop a timer when playback pauses</h2>
      <p>Open <GuideLink id="pulse">Pulse</GuideLink>, press <strong>Play</strong> and drag the Tempo slider. Each tempo change replaces the old timer. Press <strong>Pause</strong> and the playhead stops.</p>
      <p>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/pulse/src/App.tsx#L20-L29">Pulse’s <code>useEffect</code></a>, the dependencies are <code>clock</code>, <code>playing</code> and <code>tempo</code>. While playing, the effect returns the cancellation function from <code>clock.every</code>. React calls it before rerunning the effect and when the component unmounts.</p>
      <p>Use a <GuideLink id="testing-clock">controlled clock</GuideLink> to test playback one step at a time. Compare <GuideLink id="pulse-solid">Pulse Solid</GuideLink> to see the same behavior with signals.</p>

      <h2 id="react-refresh">Keep state across edits</h2>
      <p><GuideLink id="refresh">Fast Refresh</GuideLink> can preserve <code>useState</code> across a label edit. Changing hook order or a component’s key can remount it. Effects may run again, so always return cleanup for subscriptions and timers.</p>
      <p>The starter uses <GuideLink id="api-packages-react--useHotState"><code>useHotState</code></GuideLink> to recover the count by key even after a development remount. Try <GuideLink id="draft-react">restoring an editor draft</GuideLink>. To keep user data across app launches, save it separately.</p>
    </article>
  );
}
