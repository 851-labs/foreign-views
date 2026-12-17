# Pulse Solid

Program a silent light show on a grid of 64 pads. Solid signals drive the tempo and playhead, while a reactive store holds the pattern for each track.

![Pulse Solid paused at 144 BPM with 28 active pads and step 12 selected](screenshots/pulse-solid.png)

*The steps below recreate this pattern from a fresh launch.*

## Run

After [setup](../../README.md#open-a-native-window), run this command from the repository root.

```sh
bun run start pulse-solid
```

For live edits, run `bun run dev pulse-solid`. Edit the **Light sequencer** subtitle in [App.tsx](src/App.tsx) and save.

## Try it

1. Set the tempo to **144 BPM** and click **Shift**. The **Iris** pad at **16** wraps to **01**.
2. Turn on **Coral 04**, **Gold 03**, **Mint 09** and **Iris 12**. The active pad count rises from 24 to 28.
3. Click **12** above the grid. The outline moves to step 12 and the Gold, Mint and Iris bars reach full height.

## Source

- [App.tsx](src/App.tsx) updates a single pad in `togglePad` and marks the current step with `createSelector`.
- Compare [Pulse React](../pulse/README.md) and its [row update](../pulse/src/App.tsx).
- The [parity tests](../pulse/tests/parity.test.ts) apply identical edits to both renderers and compare their view trees.
