import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Layout() {
  return (
    <article id="layout">
      <h1>Layout &amp; styling</h1>
      <p>Keep a station’s status pinned to the trailing edge as the window resizes. Animate a color change and update one live reading without rerendering its parent.</p>

      <h2 id="stacks">Keep a status label at the trailing edge</h2>
      <p>After <GuideLink id="setup">setting up the SDK checkout</GuideLink>, save <code>Status.tsx</code> at its root. In this React example, <GuideLink id="api-components-h-stack">HStack</GuideLink> places the station and its status side by side. A <GuideLink id="api-components-spacer">Spacer</GuideLink> takes up the room between them.</p>
      <Snippet file="Status.tsx">{`import { useState } from "react";
import { Button, HStack, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Station", width: 520, minWidth: 340, height: 240,
};

export default function Status() {
  const [live, setLive] = useState(false);
  return (
    <VStack spacing={20} insetX={24} top={32}>
      <HStack spacing={12} fill height={80} insetX={18}
        radius={18} background={live ? 0xd3f4e0 : 0xe7ebf3}
        animation="easeInOut" duration={0.25}>
        <Symbol icon="waveform" symbolSize={24} accessibilityHidden />
        <VStack align="leading" spacing={4}>
          <Text weight="semibold" singleLine>North Ridge</Text>
          <Text secondary digits>91.7 MHz</Text>
        </VStack>
        <Spacer />
        <Text>{live ? "Live" : "Idle"}</Text>
      </HStack>
      <Button onPress={() => setLive(v => !v)}>
        {live ? "Stop" : "Start"}
      </Button>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Status.tsx`}</Snippet>
      <p>Narrow the window to 340 points, then widen it. Idle stays at the trailing edge. Remove <code>{`<Spacer />`}</code> and save to see the labels move together. Restore it before the next step. <GuideLink id="api-components-v-stack--align"><code>VStack.align</code></GuideLink> lines up the two leading edges. <GuideLink id="api-components-h-stack--alignY"><code>HStack.alignY</code></GuideLink> controls vertical alignment across a row.</p>

      <h2 id="modifiers">Decide what should stretch</h2>
      <p>SwiftUI applies padding before it sizes the frame and draws its background. In the card, <code>insetX</code> leaves 18 points inside each edge. The outer stack adds another 24 points outside the color. Change <GuideLink id="api-components-h-stack--spacing"><code>spacing</code></GuideLink> to adjust the gap between the icon and the text while keeping the card edges in place.</p>
      <p>Use <GuideLink id="api-components-style--fill"><code>fill</code></GuideLink> for available width and <GuideLink id="api-components-style--grow"><code>grow</code></GuideLink> for available height. If the card refuses to resize, look for a fixed <code>width</code> on it or a parent. See <GuideLink id="api-components-style">shared style properties</GuideLink> for constraints, insets and materials.</p>

      <h2 id="animation-style">Animate a state change</h2>
      <p>Click Start. The status changes to Live while the background fades to green. Both colors belong to the same mounted row. Changing the row’s key would create a new row with no previous color to interpolate from.</p>
      <p>Try <code>animation="snappy"</code> or change the <GuideLink id="api-components-style--duration">duration in seconds</GuideLink>. SwiftUI respects Reduce Motion. The status text conveys the change even without motion or color.</p>

      <h2 id="text-symbols">Make the card readable</h2>
      <p>Use <GuideLink id="api-components-text--digits"><code>digits</code></GuideLink> to stop a changing number from shifting its neighbors. If the station name gets cut off, replace <code>singleLine</code> with <GuideLink id="api-components-text--lineLimit"><code>{`lineLimit={2}`}</code></GuideLink> and give the row enough height.</p>
      <p>The waveform repeats information in the text, so <GuideLink id="api-components-style--accessibilityHidden"><code>accessibilityHidden</code></GuideLink> keeps it out of VoiceOver. Give a meaningful <GuideLink id="api-components-symbol">Symbol</GuideLink> or <GuideLink id="api-components-image--source">embedded image</GuideLink> a spoken name with <code>accessible</code>.</p>

      <h2 id="text-bindings">Update one reading directly</h2>
      <p>For a reading that changes more often than its surroundings, connect a <GuideLink id="api-packages-core--signal">signal</GuideLink> directly to <GuideLink id="api-components-text--bind"><code>Text.bind</code></GuideLink>. Save this second example as <code>Reading.tsx</code> in the checkout root.</p>
      <Snippet file="Reading.tsx">{`import { useMemo } from "react";
import { signal } from "@foreign-views/core";
import { Button, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Signal", width: 320, height: 220,
  appearance: "dark" as const,
};

export default function Reading() {
  const level = useMemo(() => signal(-82), []);
  const label = useMemo(() => level.map(dbm => ({
    text: dbm + " dBm",
    color: dbm < -95 ? 0xffbd58 : 0x7be2ce,
  })), [level]);

  return (
    <VStack spacing={18}>
      <Text bind={label} size={28} digits />
      <Button onPress={() => level.set(level.get() === -82 ? -101 : -82)}>
        Change reading
      </Button>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Reading.tsx`}</Snippet>
      <p>Click Change reading. The label switches from mint to amber. The binding owns its text and color, so leave children and a separate <code>color</code> prop off that label. Use <GuideLink id="api-packages-core--binding"><code>binding</code></GuideLink> to connect an existing store, or see how <GuideLink id="relay-load">Relay updates mounted readings</GuideLink>.</p>

      <h2 id="gradients">Layer a background behind content</h2>
      <p>For a gradient behind the entire card, place a <GuideLink id="api-components-linear-gradient">LinearGradient</GuideLink> first inside a <GuideLink id="api-components-z-stack">ZStack</GuideLink> and the row second. Remove the row’s opaque background so the gradient shows through. For a surface that varies along both axes, try the <GuideLink id="api-components-mesh-gradient--points">MeshGradient point grid</GuideLink>.</p>
      <p><GuideLink id="solid">Solid</GuideLink> accepts the same layout props. For plain AppKit, start with <GuideLink id="api-appkit-ns-stack-view">NSStackView</GuideLink>. To change how far the window can shrink, set its <GuideLink id="window-options">minimum size</GuideLink>.</p>
    </article>
  );
}
