# Direct property bindings

Use a binding for a frequently changing readout with stable layout, such as the radio levels in [Relay](../apps/relay/src/Catalog.tsx). React or Solid owns the row, its position and the lifetime of its native text view. A new reading can update that view without running the row component again. SwiftUI still decides what needs layout and drawing.

For an ordinary counter, React state or a Solid signal is usually enough. A direct binding is useful when the value already lives in an external store or many independent readings change together.

## A React example

Save this file as `Meter.tsx` in the repository root and run `bun run dev Meter.tsx`.

```tsx
import { useMemo } from "react";
import { signal } from "@foreign-views/core";
import { Button, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = { title: "Radio", width: 320, height: 220 };

export default function Meter() {
  const level = useMemo(() => signal(-82), []);
  const display = useMemo(() => level.map(dbm => ({
    text: dbm + " dBm",
    color: dbm < -95 ? 0xffad45 : 0x49be90,
  })), [level]);

  return <VStack spacing={16}>
    <Text mono size={24} bind={display} />
    <Button onPress={() => level.set(level.get() === -82 ? -101 : -82)}>
      Change signal
    </Button>
  </VStack>;
}
```

The hook keeps each source stable across renders of the same meter. Pressing the button changes two properties of a single mounted node. React can still change other props such as `size`, move the row, or remove it.

A binding can yield a string, a number, or an object with a required `text` and optional `color` and `opacity`. Use a 24-bit RGB integer for color and a value from 0 to 1 for opacity. Omit children on a bound `Text`. Each property has one writer. For example, `<Text color={0xffad45} bind={level} />` works when `level` only returns a number. Providing a static color alongside a binding that also supplies color raises an error. Removing an optional bound property clears it in SwiftUI.

## Bind a control

`bindProps` accepts `disabled` and `opacity` on styled views. A `Button` or `Action` also accepts `selected`. Use a boolean source for disabled and selected, and a finite number from 0 through 1 for opacity. This entire file works with `bun run dev Lock.tsx`. For Solid, import the controls from `@foreign-views/swiftui/solid` and launch with `--solid`.

```tsx
import { signal } from "@foreign-views/core";
import { Button, HStack } from "@foreign-views/swiftui/react";

export const windowOptions = { title: "Lock", width: 320, height: 150 };
const locked = signal(false);
const opacity = locked.map(value => value ? 0.4 : 1);

export default function Lock() {
  return <HStack spacing={12}>
    <Button label="Lock" onPress={() => locked.set(true)}
      bindProps={{ disabled: locked, selected: locked, opacity }} />
    <Button label="Reset" onPress={() => locked.set(false)} />
  </HStack>;
}
```

Lock changes three properties on a single view. The two booleans use the same subscription. Selected sets an accessibility trait and provides check state in menus. Use color or opacity to give a plain button an additional visual indication. The [live test](../tools/check/apps/inspector.ts) checks the 27-byte update in both renderers. Avoid a static prop for any key the binding owns. In particular, a `Text` whose `bind` result supplies opacity cannot also use `bindProps.opacity`.

[AppKit controls](appkit.md) and app-owned modules take `layout: { bindProps: { disabled, opacity } }` for the outer view. A native implementation still determines what its disabled state does. Direct layout changes use the existing handle and leave the module configuration and data alone. For example, inside a plain TypeScript app use `new NSButton({ title: "Save", layout: { bindProps: { disabled: locked } } })`.

## Connect an existing store

The `binding` helper takes a snapshot reader and a function that subscribes a listener and returns its cleanup. In a React row, keep the resulting binding stable until its feed or ID changes.

```tsx
import { useMemo } from "react";
import { binding } from "@foreign-views/core";
import { Text } from "@foreign-views/swiftui/react";

type Feed = {
  read(id: string): number;
  observe(id: string, notify: () => void): () => void;
};

export function Reading({ feed, id }: { feed: Feed; id: string }) {
  const reading = useMemo(() => binding(
    () => feed.read(id),
    notify => feed.observe(id, notify),
  ), [feed, id]);

  return <Text mono bind={reading} />;
}
```

The snapshot should remain identical until its value changes. Return a fresh object after an edit to an object-valued snapshot. The `map` helper caches its result by `Object.is` and runs only when the projected value is read. Keep that function pure. Each mounted label subscribes independently, so an external store should support multiple listeners for one ID.

Solid also accepts the same bindings. A source created with `signal` from `@foreign-views/core` works in either renderer. For state already owned by Solid, `<Text>{level()}</Text>` with Solid’s own `createSignal` already tracks the expression.

## Commit timing and cleanup

- `set` updates the value returned by `get` immediately. Synchronous writes coalesce into one patch per node during the next renderer commit or microtask. An unchanged result sends zero bytes.
- To flush pending writes when a synchronous operation finishes, wrap it in `batchBindings(() => feed.scan(seconds, 512))`. Nested batches flush at the end of the outer batch. An async continuation starts a new batch.
- The host waits for the initial native mount to succeed before subscribing. It rechecks the snapshot after subscribing to catch an update that arrived during the mount.
- Reordering keyed rows retains their subscriptions. Replacing a source disconnects its previous listener even when both readings match. Removing a row or unmounting the app releases its readers.
- A rejected packet leaves the last accepted snapshot intact. The next notification or renderer commit samples the latest desired value and retries. A rejected initial mount needs a renderer retry since it has no subscriptions yet.
- Only the latest display value is coalesced. Presses, text edits and submits still travel through the renderer’s ordered event path.

Run `bun test bindings.test` for [core validation](../packages/core/tests/bindings.test.tsx), [property updates in both renderers](../packages/core/tests/property-bindings.test.tsx) and [React bindings](../packages/react/tests/bindings.test.tsx). The [host tree](../packages/core/src/tree.ts) and [signal implementation](../packages/core/src/bindings.ts) share the same binary patch writer as ordinary JSX updates.
