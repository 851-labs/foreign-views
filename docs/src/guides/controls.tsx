import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Controls() {
  return (
    <article id="controls">
      <h1>Native controls</h1>
      <p>Import controls from <code>@foreign-views/react</code> or <code>@foreign-views/solid</code>. SwiftUI handles input and focus. The examples here use React hooks. In Solid, bind the same props to signals and call their setters in the handlers.</p>
      <h2 id="component-lookup">Look up a component</h2>
      <p>List built-in components or look up an individual control. The terminal report includes property types, callbacks and a JSX example. Add <code>--json</code> for tooling. For plain TypeScript controls see <GuideLink id="appkit">AppKit</GuideLink>.</p>
      <Snippet>{`bun run describe
bun run describe Button
bun run describe Slider --json`}</Snippet>
      <p>Use <code>bindProps</code> to drive <code>disabled</code>, <code>opacity</code> or <code>selected</code> on supported controls from a source. Give each property one writer. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/bindings.md#bind-a-control">control bindings</a>.</p>
      <h2 id="buttons">Buttons &amp; actions</h2>
      <p>Give <code>Button</code> text children or a <code>label</code> and an <code>onPress</code> handler. Glass is the default style. Use <code>prominent</code> for the primary action, <code>large</code> for a larger control, or <code>variant="plain"</code> or <code>variant="borderless"</code> for a quieter style.</p>
      <Snippet file="Playback.tsx">{`import { useState } from "react";
import { Action, Button, HStack, Symbol, Text } from "@foreign-views/react";

export function Playback() {
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <HStack spacing={16}>
      <Button prominent icon={playing ? "pause.fill" : "play.fill"}
        label={playing ? "Pause" : "Play"}
        onPress={() => setPlaying(v => !v)} />
      <Action label="Favorite" selected={saved}
        onPress={() => setSaved(v => !v)}>
        <Symbol icon={saved ? "star.fill" : "star"} />
        <Text>Favorite</Text>
      </Action>
    </HStack>
  );
}`}</Snippet>
      <p>With <code>icon</code>, a button shows an SF Symbol and uses <code>label</code> for accessibility. Set <code>symbolSize</code> or change the <code>bounce</code> number to animate the symbol. Use <code>Action</code> for custom children inside a plain native button. It requires <code>label</code> and <code>onPress</code> and supports <code>selected</code>.</p>
      <h2 id="menus">Menus &amp; shortcuts</h2>
      <p>Use <code>Menu</code> to present native commands. Its children can be buttons, dividers, or nested menus. Give every icon-only control a descriptive label. A menu item can show its selection with <code>selected</code>.</p>
      <Snippet file="SortMenu.tsx">{`import { useState } from "react";
import { Button, Divider, Menu } from "@foreign-views/react";

export function SortMenu() {
  const [sort, setSort] = useState("Name");
  return (
    <Menu label="Sort" icon="arrow.up.arrow.down">
      {["Name", "Date"].map(key => (
        <Button key={key} label={key} selected={sort === key}
          onPress={() => setSort(key)} />
      ))}
      <Divider />
      <Button label="Reset" onPress={() => setSort("Name")} />
    </Menu>
  );
}`}</Snippet>
      <p>Assign a keyboard shortcut to <code>Button</code> or <code>Action</code> using <code>shortcut="cmd+n"</code>, <code>shortcut="cmd+shift+r"</code>, or a named key such as <code>"space"</code>. The shortcut follows the native control’s availability. Place one direct <code>Menu</code> child with <code>variant="context"</code> inside an <code>Action</code> to add a right-click menu.</p>
      <h2 id="inputs">Fields, switches &amp; sliders</h2>
      <p>All three take a descriptive <code>label</code>, a controlled <code>value</code>, and an <code>onChange</code> callback. The callback receives the new value directly.</p>
      <Snippet file="Settings.tsx">{`import { useState } from "react";
import { Slider, Text, TextField, Toggle, VStack } from "@foreign-views/react";

export function Settings() {
  const [name, setName] = useState("");
  const [sound, setSound] = useState(true);
  const [volume, setVolume] = useState(0.5);
  return (
    <VStack spacing={16} insetX={24}>
      <TextField label="Your name" variant="rounded"
        value={name} onChange={setName}
        onSubmit={() => console.log(name)} />
      <Toggle label="Sound" value={sound} onChange={setSound} />
      <Slider label="Volume" value={volume} disabled={!sound}
        onChange={setVolume} />
      <Text digits>{Math.round(volume * 100)}%</Text>
    </VStack>
  );
}`}</Snippet>
      <dl>
        <dt>TextField</dt><dd>Uses a string. <code>onSubmit()</code> fires on Return after pending edits have reached React. The default style is plain. Set <code>variant="rounded"</code> for a bordered field. Use <code>size</code> to set the font size.</dd>
        <dt>Toggle</dt><dd>Uses a boolean. SwiftUI renders a switch with the label beside it.</dd>
        <dt>Slider</dt><dd>Uses a finite number within the inclusive range from <code>min</code> to <code>max</code>. The default is 0 through 1. The label is available to accessibility tools. Add a separate <code>Text</code> for a visible readout.</dd>
      </dl>
      <h2 id="focus">Focus &amp; multiline text</h2>
      <p>Change <code>focusToken</code> to a positive number to request focus, then set it to zero to blur. Increment it for each new request. With <code>multiline</code>, the field becomes a native text editor and Return inserts a newline. Give the editor a height and provide a separate submit button.</p>
      <h2 id="controlled-input">Handling edits</h2>
      <p>SwiftUI reflects an edit immediately. Accepting the value in React avoids sending it back to the control. If your handler rejects or adjusts it, the renderer sends a corrective update. See <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/components.ts">component types</a> for all available props.</p>
    </article>
  );
}
