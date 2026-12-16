import { Examples } from "../components/Examples";
import { Snippet } from "../components/Snippet";

export default function Refresh() {
  return (
    <article id="refresh">
      <h1>Fast Refresh</h1>
      <p>Save a TypeScript edit without closing the native window. The development runner uses hot module replacement (HMR) to update app code while keeping the worker, native window, and bridge alive.</p>
      <h2 id="try-refresh">Try an edit</h2>
      <Snippet>{`bun run dev pulse`}</Snippet>
      <p>Turn off a pad and change the tempo. In <code>apps/pulse/App.tsx</code>, change “Light sequencer” and save. Compare with <code>bun run dev pulse-solid</code> and the matching view in <code>apps/pulse-solid/App.tsx</code>.</p>
      <h2 id="refresh-state">What keeps state</h2>
      <dl>
        <dt>AppKit</dt><dd>The window stays open while a new builder creates its content. Save data in <code>createHotState</code> and release old subscriptions with <code>onHotDispose</code>. A failed build leaves the previous views and handlers available.</dd>
        <dt>React</dt><dd>Compatible edits preserve hook state. Changing hook order, a key, or the shape of the component tree can remount views. Effects can run again. Clean up timers and subscriptions.</dd>
        <dt>Solid</dt><dd>Named components can keep compatible signal state across JSX-only edits. Changing component logic, dependencies, or root identity can remount a component and reset its state.</dd>
      </dl>
      <p>Imported <code>.metal</code> changes rebuild the GPU pipeline. Editing a <code>WebView</code>’s HTML reloads its document. Changing only the <code>payload</code> keeps the page alive.</p>
      <h2 id="hot-state">Restore a draft after a remount</h2>
      <p>Use <code>createHotState</code>, <code>useHotState</code> or <code>createHotSignal</code> to keep a particular value even when an edit remounts its component. Save the file below in the repository root and run it.</p>
      <Examples section="hot-state" name="Draft">
        <>
          <Snippet file="Draft.ts">{`import {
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
}`}</Snippet>
          <Snippet>{`bun run dev Draft.ts`}</Snippet>
          <p>Type a sentence. Change the padding to 46 and save. The new editor starts with your sentence. AppKit hot state uses a structured clone, so keep the draft as data and recreate the controls on each edit.</p>
        </>
        <>
          <Snippet file="Draft.tsx">{`import { TextField, useHotState } from "@foreign-views/react";

export const windowOptions = {
  title: "Draft", width: 420, height: 220,
};

export default function Draft() {
  const [body, setBody] = useHotState("compose/body", "", 1);
  return (
    <TextField label="Draft" multiline
      value={body} onChange={setBody} />
  );
}`}</Snippet>
          <Snippet>{`bun run dev Draft.tsx`}</Snippet>
          <p>Type a sentence. Import <code>useState</code> from React, call <code>useState(0)</code> before the draft hook, and save. Changing hook order remounts the component. Your sentence should return.</p>
        </>
        <>
          <Snippet file="SolidDraft.tsx">{`/** @jsxImportSource @foreign-views/solid */
import { TextField, createHotSignal } from "@foreign-views/solid";

export const windowOptions = {
  title: "Draft", width: 420, height: 220,
};

export default function Draft() {
  const [body, setBody] = createHotSignal("compose/body", "", 1);
  return (
    <TextField label="Draft" multiline
      value={body()} onChange={setBody} />
  );
}`}</Snippet>
          <Snippet>{`bun run dev --solid SolidDraft.tsx`}</Snippet>
          <p>Type a sentence, rename the component to <code>Editor</code>, and save. The replacement component should recover the same draft.</p>
        </>
      </Examples>
      <p>The first argument is a stable key. Use a different key for each mounted value. The second argument is the initial value. Change the optional version from 1 to 2 and save to reset the draft.</p>
      <p>Values live in the current development worker. Ordinary unmounts and app restarts discard them. Duplicate keys are skipped. Cursor position, focus, and scroll position depend on the native view. See <a href="https://github.com/851-labs/foreign-views/blob/main/docs/session.md">session lifetime and resets</a>.</p>
      <h2 id="refresh-errors">Recover from errors</h2>
      <p>A syntax error leaves the previous UI running. Fix the file and save again to retry. A render exception can reset affected state. A shader compile error keeps the last working pipeline and calls <code>onError</code>.</p>
      <h2 id="refresh-restart">When to restart</h2>
      <p>Restart after editing <code>windowOptions</code>, SDK internals, or Swift sources. The development command rebuilds the native library. A standalone app has no file watcher.</p>
      <p>Read the <a href="https://github.com/851-labs/foreign-views/blob/main/tools/dev.ts">development runner</a> and the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/solid/src/compiler.ts">Solid compiler</a>.</p>
    </article>
  );
}
