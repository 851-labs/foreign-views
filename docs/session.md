# Keep a draft through a development remount

Save a snippet in the repository root and run it with `bun run dev`. Compatible edits already preserve framework state. When an edit changes React’s hook order or replaces a Solid component owner, opt in to restoring individual data values.

## Plain TypeScript and AppKit

```ts
import { column, createHotState, NSButton, NSTextField } from "@foreign-views/appkit";

export const windowOptions = { title: "Score", width: 360, height: 200 };

export default function Score() {
  const score = createHotState("score", 0, 1);
  const value = new NSTextField({ text: String(score.value), size: 26 });
  const add = new NSButton({ title: "Add", onPress() {
    score.value += 1;
    value.stringValue = String(score.value);
  } });
  return column([value, add], { spacing: 12, padding: 36 });
}
```

Save as `Score.ts`. Run `bun run dev Score.ts`, press Add twice, then change `+= 1` to `+= 10` and save. The score stays at 2. Press Add to get 12. Bump the version to 2 and save to reset the score.

The [development runner](../packages/appkit/src/dev.ts) watches app sources and imported JSON, text, HTML and Metal assets. A save rebuilds the content view inside the same window. Native handles change. A syntax error, failed builder or rejected native transaction leaves the previous controls and callbacks usable. Fix the error and save again. Restart for changes to the window options, installed packages, native module interface or Swift source.

Call `createHotState` during synchronous construction. It returns a mutable `{ value }` box. Write to native properties explicitly when state changes. The runner uses `structuredClone` to copy each saved value before evaluating a replacement. Keep data cloneable. [Logbook](../apps/logbook/src/App.ts) retains the current file snapshot, filters and selection, while [Scope](../apps/scope/src/App.ts) retains its playback and preset settings. GPU state, scroll offsets, focus and other view-local state can reset.

Register development-only cleanup with `onHotDispose(callback)` inside the builder. Each candidate owns its callbacks. Failed builds release theirs immediately. A working build releases its callbacks on replacement or shutdown. The runner cannot undo arbitrary module side effects. Keep effects out of module scope. In standalone apps `onHotDispose` does nothing. Run `bun run check appkit-refresh` for the [live window check](../tools/check/refresh/appkit.ts).

## React

```tsx
import { useHotState } from "@foreign-views/react";
import { TextField } from "@foreign-views/swiftui/react";

export default function Draft() {
  const [body, setBody] = useHotState("compose/body", "", 1);
  return <TextField label="Draft" multiline value={body} onChange={setBody} />;
}

export const windowOptions = { title: "Draft", width: 420, height: 220 };
```

Save as `Draft.tsx` and run `bun run dev Draft.tsx`. Type a sentence. Import `useState` from React, insert `useState(0)` above the draft hook and save. React remounts the component, and the marked body comes back. Change the last argument from `1` to `2` and save again to start with an empty body.

## Solid

```tsx
/** @jsxImportSource @foreign-views/solid */
import { createHotSignal } from "@foreign-views/solid";
import { TextField } from "@foreign-views/swiftui/solid";

export default function Draft() {
  const [body, setBody] = createHotSignal("compose/body", "", 1);
  return <TextField label="Draft" multiline value={body()} onChange={setBody} />;
}

export const windowOptions = { title: "Draft", width: 420, height: 220 };
```

Save as `SolidDraft.tsx`, run `bun run dev SolidDraft.tsx`, and type a sentence. Rename the function and save. The new owner restores the draft under the same key and version.

### Recreate a Solid store

Use `createHotState` when the live state is a store or another object tied to a Solid owner. Pass the initial data, a factory that builds the live state, and a capture function that returns a plain data snapshot. The optional fifth argument is the schema version.

```ts
import { createHotState } from "@foreign-views/solid";
import { createStore } from "solid-js/store";

const [score, set] = createHotState(
  "score", { pads: [false, false] },
  data => createStore(data),
  ([state]) => ({ pads: [...state.pads] }),
  1,
);
```

Use this inside a component. Capture happens just before a development refresh. The factory receives the snapshot when a replacement component with the same key mounts. Copy nested arrays and keep the old owner's proxies, callbacks and timers out of the snapshot. [Pulse](../apps/pulse-solid/src/App.tsx) keeps its score, tempo, play state and cursor through such a replacement. Native handles can still change.

## Lifetime and resets

- Use a stable, unique key per mounted value. For repeated editors include the record ID, for example `compose/${message.id}/body`. A key with multiple live readers is skipped during capture.
- The version defaults to `1`. Increment it when the data shape or meaning changes. The renderer, key and version must all match.
- State stays in the current development worker. During a synchronous refresh, the adapters read a temporary snapshot taken just before applying the edit. A React layout effect tracks committed state. Solid reads its current signal under an owner and unregisters on cleanup.
- Normal unmounts release their slots. Navigating away and back, closing the app, or restarting the worker starts fresh. A deliberate key change during normal interaction keeps its usual reset behavior.
- Prefer small data values. React and Solid pass saved objects by reference. AppKit snapshots the opted-in values by structured clone. Avoid callbacks, native handles and objects tied to a disposed owner. Focus, caret position, undo history and scroll position remain subject to native view identity.
- Production and standalone builds disable restoration. No data goes to disk or over the inspector connection as part of this feature.

Run `bun test session.test.ts` from the repository root to check [session isolation and key matching](../packages/core/tests/session.test.ts), [React hook restoration](../packages/react/tests/session.test.ts) and [Solid signal restoration](../packages/solid/tests/session.test.ts).
