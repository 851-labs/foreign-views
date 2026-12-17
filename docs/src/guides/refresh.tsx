import { Examples } from "../components/Examples";
import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Refresh() {
  return (
    <article id="refresh">
      <h1>Fast Refresh</h1>
      <p>Keep a counter value, a tempo or a draft while you edit a running app. The development runner uses hot module replacement (HMR) to load the change in the same worker and keep the native window open.</p>
      <h2 id="try-refresh">Edit a label without resetting state</h2>
      <p><strong>In your project</strong>, run <code>bun run dev</code> from <code>MyCounter/</code>. Press the button twice. <GuideLink id="edit-counter">Change its caption</GuideLink> and save. The new caption should appear while the count stays at 2.</p>
      <p><strong>In the <GuideLink id="setup">SDK checkout</GuideLink></strong>, open the React version of <GuideLink id="pulse">Pulse</GuideLink>.</p>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <p>Turn off the first coral pad and change the tempo. In <code>apps/pulse/src/App.tsx</code>, change <strong>Light sequencer</strong> to <strong>Night sequencer</strong> and save. The subtitle changes. Your tempo and the 23 active pads should stay the same.</p>
      <p>Open <GuideLink id="pulse-solid">Pulse Solid</GuideLink> from a second terminal in the checkout. Repeat the same edit in <code>apps/pulse-solid/src/App.tsx</code>.</p>
      <Snippet>{`bun run dev pulse-solid`}</Snippet>
      <p>The <GuideLink id="testing-state">comparison test</GuideLink> checks the text in both trees. Keep the two subtitles identical or undo both edits before running it. For another live edit, <GuideLink id="edit-mail-menu">change a native context menu</GuideLink> in the <GuideLink id="mail">Mail example</GuideLink>.</p>
      <h2 id="refresh-state">Predict which edits preserve state</h2>
      <dl>
        <dt>AppKit</dt><dd>A new <GuideLink id="view-lifetime">builder</GuideLink> replaces the content of the same window. Native handles change. Call <GuideLink id="api-packages-appkit--createHotState"><code>createHotState</code></GuideLink> during construction and register cleanup with <GuideLink id="api-packages-appkit--onHotDispose"><code>onHotDispose</code></GuideLink>. A failed build leaves the previous views and handlers available.</dd>
        <dt><GuideLink id="react">React</GuideLink></dt><dd>Compatible edits preserve hook state. Changing hook order, a key, or the shape of the component tree can remount views. Effects can run again. Clean up timers and subscriptions.</dd>
        <dt><GuideLink id="solid">Solid</GuideLink></dt><dd>Named components can keep compatible signal state across JSX-only edits. Changing component logic, dependencies, or root identity can remount a component and reset its state.</dd>
      </dl>
      <p>Imported <code>.metal</code> changes rebuild the GPU pipeline. Editing a <code>WebView</code>’s HTML reloads its document. Changing only the <code>payload</code> keeps the page alive.</p>
      <h2 id="hot-state">Restore a draft after a remount</h2>
      <p>Opt in to restoring a specific value even if an edit replaces its component. Choose a renderer, save its file at the root of <code>foreign-views/</code> and run the command there to open a blank editor.</p>
      <Examples section="hot-state" name="Draft" items={[
        {
          file: "Draft.ts",
          code: `import {
  column, createHotState, NSTextView,
} from "@foreign-views/appkit";

export const windowOptions = {
  title: "Draft", width: 420, height: 220,
};

export default function Draft() {
  const body = createHotState("compose/body", "", 1);
  const editor = new NSTextView({
    text: body.value, editable: true, layout: { grow: true },
    onChange(text) {
      body.value = text;
      editor.set({ text });
    },
  });
  return column([editor], { padding: 38 });
}`,
          after: <>
            <p>Save as <code>Draft.ts</code>.</p>
            <Snippet>{`bun run dev Draft.ts`}</Snippet>
            <p>Type a sentence. Change the padding to 46 and save. The new editor starts with your sentence. AppKit hot state uses a structured clone, so keep the draft as data and recreate the controls on each edit.</p>
          </>,
        },
        {
          file: "Draft.tsx",
          code: `import { useHotState } from "@foreign-views/react";
import { TextField } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Draft", width: 420, height: 220,
};

export default function Draft() {
  const [body, setBody] = useHotState("compose/body", "", 1);
  return (
    <TextField label="Draft" multiline
      value={body} onChange={setBody} />
  );
}`,
          after: <>
            <p>Save as <code>Draft.tsx</code>.</p>
            <Snippet>{`bun run dev Draft.tsx`}</Snippet>
            <p>Type a sentence. Import <code>useState</code> from React, call <code>useState(0)</code> before the draft hook, and save. Changing hook order remounts the component. Your sentence should return.</p>
          </>,
        },
        {
          file: "SolidDraft.tsx",
          code: `/** @jsxImportSource @foreign-views/solid */
import { createHotSignal } from "@foreign-views/solid";
import { TextField } from "@foreign-views/swiftui/solid";

export const windowOptions = {
  title: "Draft", width: 420, height: 220,
};

export default function Draft() {
  const [body, setBody] = createHotSignal("compose/body", "", 1);
  return (
    <TextField label="Draft" multiline
      value={body()} onChange={setBody} />
  );
}`,
          after: <>
            <p>Save as <code>SolidDraft.tsx</code>.</p>
            <Snippet>{`bun run dev --solid SolidDraft.tsx`}</Snippet>
            <p>Type a sentence, rename the component to <code>Editor</code>, and save. The replacement component should recover the same draft.</p>
          </>,
        },
      ]} />
      <p>The first argument is a stable key. Give simultaneous drafts distinct keys such as <code>compose/42/body</code> and <code>compose/83/body</code>. The runner skips duplicate keys. The second argument is the initial value. Change the optional version from 1 to 2 and save to reset this draft.</p>
      <p>Keep plain data in this temporary snapshot. React and Solid retain references to objects, while AppKit clones them. Recreate subscriptions and controls after a remount. Focus, cursor and scroll position depend on the native view.</p>
      <p>Ordinary unmounts and app restarts discard these values. Save user drafts separately if they need to survive a relaunch. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/session.md">session lifetime and resets</a>.</p>
      <h2 id="refresh-errors">Recover from errors</h2>
      <p>With a working editor open, temporarily remove a closing parenthesis and save. The syntax error leaves the last working view running. Restore the parenthesis and save again to retry. A render exception can reset affected state. A shader compile error keeps the last working pipeline and calls <code>onError</code>.</p>
      <p>If an edit never appears, check that you saved the file loaded by the running command. <code>MyCounter/</code> uses its own copy of the SDK under <code>vendor/foreign-views/</code>. See <GuideLink id="troubleshooting">troubleshooting</GuideLink> for startup errors.</p>
      <h2 id="refresh-restart">Restart after a native change</h2>
      <p>Restart after editing <code>windowOptions</code>, installed packages, SDK internals or Swift sources. Stop the development command with <kbd>Control</kbd> <kbd>C</kbd>. For a starter with changes to <code>src/native/module.json</code>, run <GuideLink id="api-cli-project--modules"><code>bun run modules</code></GuideLink> in the starter directory to regenerate the bindings. Rerun the original development command to rebuild the native library and open a fresh window.</p>
      <p>A <GuideLink id="shipping-build">standalone build</GuideLink> has no watcher. To verify hot reload itself, run these commands from <code>foreign-views/</code>. They edit temporary files and check the results in offscreen native windows.</p>
      <Snippet>{`bun run check appkit-refresh
bun run check refresh
bun run check solid-refresh`}</Snippet>
      <p>Read the <a href="https://github.com/851-labs/foreign-views/blob/main/tools/cli/dev.ts">development runner</a> and the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/solid/src/compiler.ts">Solid compiler</a>.</p>
    </article>
  );
}
