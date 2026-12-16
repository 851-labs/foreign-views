import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Layout() {
  return (
    <article id="layout">
      <h1>Layout &amp; styling</h1>
      <p>Compose views with SwiftUI stacks. The renderer maps typed JSX props to native layout and appearance modifiers. Measurements use points and colors use RGB numbers.</p>
      <h2 id="stacks">Stacks</h2>
      <Snippet file="Status.tsx">{`import { HStack, Spacer, Symbol, Text, VStack } from "@foreign-views/react";

export function Status() {
  return (
    <HStack spacing={12} insetX={18} height={76} glass={22}>
      <Symbol icon="waveform" symbolSize={24} />
      <VStack align="leading" spacing={4}>
        <Text weight="semibold">Silk drift</Text>
        <Text secondary>Solar flare</Text>
      </VStack>
      <Spacer />
      <Text digits>1.0×</Text>
    </HStack>
  );
}`}</Snippet>
      <dl>
        <dt>VStack</dt><dd>Stack children vertically. Set <code>spacing</code> and horizontal <code>align</code> to <code>"leading"</code>, <code>"center"</code>, or <code>"trailing"</code>.</dd>
        <dt>HStack</dt><dd>Place children in a row. Use <code>spacing</code> and <code>alignY</code> with <code>"top"</code>, <code>"center"</code>, or <code>"bottom"</code>.</dd>
        <dt>ZStack</dt><dd>Layer children back to front. Set both <code>align</code> and <code>alignY</code> to position an overlay.</dd>
        <dt>Spacer, Divider</dt><dd>Take up remaining space or draw a separator. Set <code>vertical</code> on a divider to draw a vertical rule.</dd>
      </dl>
      <h2 id="modifiers">Shared modifiers</h2>
      <dl>
        <dt>Size</dt><dd>Use <code>width</code>, <code>height</code>, <code>minWidth</code>, <code>minHeight</code>, <code>maxWidth</code>, or <code>maxHeight</code>. <code>fill</code> requests all available width and <code>grow</code> requests all available height.</dd>
        <dt>Padding</dt><dd><code>insetX</code> sets both horizontal edges. <code>leading</code> and <code>trailing</code> override individual edges. Set <code>top</code> and <code>bottom</code> independently.</dd>
        <dt>Color</dt><dd>Use <code>color</code> for the foreground, <code>secondary</code> for subdued text, and <code>tint</code> for the accent on prominent buttons, switches, and sliders. Use <code>background</code> and <code>border</code> with values like <code>0x60e0f9</code>.</dd>
        <dt>Shape</dt><dd><code>radius</code> clips the content to rounded corners. For Liquid Glass, set <code>glass="capsule"</code> or a corner radius such as <code>{`glass={18}`}</code>.</dd>
        <dt>Motion</dt><dd>Use <code>opacity</code> between 0 and 1, <code>fade</code> in seconds for opacity changes, and <code>transition</code> for insertion and removal.</dd>
        <dt>Interaction</dt><dd>Use <code>disabled</code> to disable a view subtree. Provide <code>help</code> for tooltips and <code>accessible</code> for an accessibility label. Use <code>accessibilityGroup</code> on a stack to keep related controls together and <code>accessibilityHidden</code> on decoration or duplicate readouts. AppKit views take labels and visibility in <code>layout</code>.</dd>
      </dl>
      <h2 id="animation-style">Motion &amp; materials</h2>
      <p>Specify two states in TypeScript and let SwiftUI interpolate between them. Keep the same view mounted and supply the property at both ends of the change.</p>
      <Snippet file="Indicator.tsx">{`import { HStack } from "@foreign-views/react";

export function Indicator({ active }: { active: boolean }) {
  return (
    <HStack width={32} height={8} radius={4}
      background={active ? 0xadf5cf : 0x495067}
      offsetX={active ? 36 : 0}
      animation="snappy" duration={0.2} />
  );
}`}</Snippet>
      <dl>
        <dt>Transforms</dt><dd><code>offsetX</code> and <code>offsetY</code> move a view in points. <code>scaleEffect</code> is a scale factor. <code>rotation</code> uses degrees.</dd>
        <dt>Animation</dt><dd>Choose <code>"spring"</code>, <code>"snappy"</code>, <code>"linear"</code>, <code>"easeIn"</code>, <code>"easeOut"</code>, or <code>"easeInOut"</code>. Set <code>duration</code> in seconds and <code>bounceAmount</code> between −1 and 1 for spring motion. Native animations respect Reduce Motion.</dd>
        <dt>Materials</dt><dd>Use <code>material</code> with <code>"sidebar"</code>, <code>"popover"</code>, <code>"headerView"</code>, or <code>"underWindowBackground"</code>. Set <code>backgroundOpacity</code> to fade a background independently of its contents.</dd>
        <dt>Message bubbles</dt><dd>Add <code>tail="leading"</code> or <code>tail="trailing"</code> to a rounded background for a conversation bubble.</dd>
      </dl>
      <h2 id="text-symbols">Text, symbols &amp; images</h2>
      <p><code>Text</code> takes strings, numbers, or a mix of both. Set <code>size</code>, <code>weight</code>, <code>rounded</code>, <code>mono</code>, <code>italic</code>, or <code>tracking</code> to style it. Use <code>digits</code> for even digit widths and <code>numeric</code> to animate number changes.</p>
      <p>Use <code>singleLine</code> or <code>lineLimit</code> for wrapping, <code>scale</code> for the minimum font scale, and <code>selectable</code> to allow text selection. Use <code>textAlign</code> for multiline labels. Set <code>lineSpacing</code> to add space between lines or <code>lineHeight</code> to set an exact height in points. <code>Symbol</code> renders an SF Symbol by <code>icon</code> name with optional <code>symbolSize</code> and <code>weight</code>.</p>
      <p><code>Image</code> accepts a base64-encoded image or an image data URL as its <code>source</code>. Set a width and height, then use <code>fit="fit"</code> to keep the whole image or <code>fit="fill"</code> to cover the frame. Keep encoded data within 8 MiB. Set <code>accessible</code> to a VoiceOver label for meaningful images. Leave it out for decorative images.</p>
      <h2 id="text-bindings">Direct text bindings</h2>
      <p>Connect a <code>Text</code> view to a changing value with <code>bind</code>. The shared core subscribes to the source and patches the mounted label directly. Use this for readings that change more often than their surrounding UI.</p>
      <Snippet file="Reading.tsx">{`import { useMemo } from "react";
import { signal } from "@foreign-views/core";
import { Button, Text, VStack } from "@foreign-views/react";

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
      <p>Click <strong>Change reading</strong>. The label switches from mint to amber. Both React and Solid accept the same binding. Solid can also track a signal read directly in JSX.</p>
      <p>A binding supplies a string, number, or object with <code>text</code> and optional <code>color</code> and <code>opacity</code>. Omit children and any props supplied by the binding. Keep the source and mapped result stable across renders.</p>
      <p>Use <code>binding(getSnapshot, subscribe)</code> for an external store with immutable snapshots. Updates flush with a renderer commit or on the next microtask. Group synchronous changes in <code>batchBindings</code> to flush when the outermost batch returns. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/bindings.md">the binding guide</a> or explore <GuideLink id="relay">Relay’s radio readings</GuideLink>.</p>
      <h2 id="gradients">Gradients</h2>
      <p><code>LinearGradient</code> draws a strip of <code>colors</code> from leading to trailing, or top to bottom with <code>vertical</code>. <code>MeshGradient</code> accepts a rectangular grid of at least two columns and two rows. Supply one color per point in row order.</p>
      <Snippet file="Background.tsx">{`import { MeshGradient } from "@foreign-views/react";

export function Background() {
  return (
    <MeshGradient columns={2}
      points={[[0, 0], [1, 0], [0, 1], [1, 1]]}
      colors={[0x235dff, 0x18ddea, 0xb33aff, 0xff567c]} />
  );
}`}</Snippet>
      <p>Each coordinate accepts a number or a wave with <code>base</code>, <code>amplitude</code>, <code>frequency</code>, and optional <code>phase</code>. SwiftUI evaluates <code>base + amplitude × sin(time × frequency + phase)</code> in seconds. For example, a horizontal coordinate of <code>{`{ base: 0.5, amplitude: 0.1, frequency: 2 }`}</code> oscillates from 0.4 to 0.6.</p>
    </article>
  );
}
