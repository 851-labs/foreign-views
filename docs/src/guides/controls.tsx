import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Controls() {
  return (
    <article id="controls">
      <h1>Native controls</h1>
      <p>Wire a click and a keyboard shortcut to the same command, then keep a field, switch and slider in sync. These examples use React state. In <GuideLink id="solid">Solid</GuideLink>, read a signal in each prop and call its setter in the handler. For plain TypeScript, see <GuideLink id="api-appkit">AppKit controls</GuideLink>.</p>

      <h2 id="buttons">Make an action work by mouse and keyboard</h2>
      <p>After <GuideLink id="setup">setup</GuideLink>, save <code>Playback.tsx</code> in the checkout root. Use <GuideLink id="api-components-button">Button</GuideLink> for a standard command and <GuideLink id="api-components-action">Action</GuideLink> to make a custom row one clickable target.</p>
      <Snippet file="Playback.tsx">{`import { useState } from "react";
import { Action, Button, HStack, Menu, Symbol, Text } from "@foreign-views/react";

export const windowOptions = { title: "Player", width: 440, height: 180 };

export default function Playback() {
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState(false);
  const [speed, setSpeed] = useState(1);
  return (
    <HStack spacing={18}>
      <Button prominent shortcut="space"
        icon={playing ? "pause.fill" : "play.fill"}
        label={playing ? "Pause" : "Play"}
        onPress={() => setPlaying(v => !v)} />
      <Action label="Favorite" selected={saved}
        onPress={() => setSaved(v => !v)}>
        <Symbol icon={saved ? "star.fill" : "star"} />
        <Text>Favorite</Text>
      </Action>
      <Menu label={"Speed " + speed + "×"}>
        {[1, 1.5, 2].map(rate => (
          <Button key={rate} label={rate + "×"}
            selected={speed === rate} onPress={() => setSpeed(rate)} />
        ))}
      </Menu>
    </HStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Playback.tsx`}</Snippet>
      <p>Click Play, then press Space. The icon changes to Pause and back. This example changes the controls without playing audio. The icon replaces the visible title, so update its <GuideLink id="api-components-button--label">accessible label</GuideLink> along with the symbol.</p>

      <h2 id="menus">Show which menu command is active</h2>
      <p>Choose 1.5× from Speed and reopen the menu. Each item gets a boolean <GuideLink id="api-components-button--selected"><code>selected</code></GuideLink> derived from one speed. Favorite uses the same prop to expose its state to assistive technology and a filled star to show that state visually.</p>
      <p>Use <GuideLink id="api-components-button--shortcut"><code>shortcut</code></GuideLink> for a command such as <code>cmd+shift+r</code>. For a right-click command, put a <GuideLink id="api-components-menu--variant"><code>Menu variant="context"</code></GuideLink> directly inside an <code>Action</code> or <code>SidebarItem</code>. Capture the clicked row’s ID, as in <GuideLink id="mail-target">Mail’s mailbox menu</GuideLink>.</p>

      <h2 id="inputs">Connect a field, switch and slider</h2>
      <p>Save <code>Settings.tsx</code> in the same directory. Each <code>onChange</code> receives the new value directly. The switch controls whether the slider accepts input.</p>
      <Snippet file="Settings.tsx">{`import { useState } from "react";
import { Slider, Text, TextField, Toggle, VStack } from "@foreign-views/react";

export const windowOptions = { title: "Settings", width: 380, height: 300 };

export default function Settings() {
  const [name, setName] = useState("");
  const [preset, save] = useState("Untitled");
  const [sound, setSound] = useState(true);
  const [volume, setVolume] = useState(0.5);
  return (
    <VStack spacing={14} insetX={32} top={32}>
      <Text weight="bold">{preset}</Text>
      <TextField label="Preset name" variant="rounded"
        value={name} onChange={setName}
        onSubmit={() => save(name.trim() || "Untitled")} />
      <Toggle label="Sound" value={sound} onChange={setSound} />
      <Slider label="Volume" value={volume} disabled={!sound}
        onChange={setVolume} />
      <Text digits>Volume {Math.round(volume * 100)}%</Text>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Settings.tsx`}</Snippet>
      <p>Type Studio and press Return. <GuideLink id="api-components-text-field--onSubmit"><code>onSubmit</code></GuideLink> reads the latest name and updates the heading. Drag Volume and turn Sound off. The slider keeps its last value. Its default range is 0–1, so the visible readout multiplies by 100.</p>

      <h2 id="focus">Move focus or accept a line break</h2>
      <p>Change <GuideLink id="api-components-text-field--focusToken"><code>focusToken</code></GuideLink> to a positive number to focus a field. Increment it for each request and set it to zero to clear focus in content. For a longer draft, use <code>multiline</code> and a height. Return now inserts a newline, so give the draft a separate submit button.</p>

      <h2 id="controlled-input">Diagnose a value that snaps back</h2>
      <p>Turn Sound back on. Try replacing <code>{`onChange={setVolume}`}</code> with <code>{`onChange={() => {}}`}</code>. The native slider moves, then the renderer restores the value your component kept. Accept the change in state to keep the edit. For <GuideLink id="api-components-style--bindProps">bound properties</GuideLink>, omit the competing static prop.</p>
      <p>From the checkout root, run <code>bun test ./packages/react/tests/renderer.test.tsx</code> to check accepted and rejected edits in memory. See <GuideLink id="testing">State &amp; testing</GuideLink> to write a similar test.</p>

      <h2 id="component-lookup">Look up another control</h2>
      <p>Browse the <GuideLink id="api-components">component reference</GuideLink> or run these commands in the checkout root. They print component names, a typed example and machine-readable slider details without opening a window.</p>
      <Snippet>{`bun run describe
bun run describe Button
bun run describe Slider --json`}</Snippet>
    </article>
  );
}
