# Pulse React

Build a silent light sequence on four tracks. As the playhead moves through 16 steps, the colored bars beside **Pulse** show which tracks light up.

![Pulse paused on step 01 with 24 active pads and the tempo set to 108 BPM](../../docs/media/pulse-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this command from the repository root.

```sh
bun run start pulse
```

For live edits, run `bun run dev pulse`. Edit the **Light sequencer** subtitle in [App.tsx](src/App.tsx) and save.

## Try it

1. Click the **Coral** pad under **01**. The coral bar shrinks and the active pad count drops from 24 to 23.
2. Click the eye beside **Mint**. Its eight lit pads dim and the count falls to 15. Click again to restore them.
3. Press **Space** to play. Drag the tempo slider to change the speed, then press **Space** again to pause.

## Source

- [App.tsx](src/App.tsx) schedules playback with `useEffect` and replaces one row in `togglePad`.
- [model.ts](src/model.ts) defines the starting pattern and the duration of each step.
- Compare [Pulse Solid](../pulse-solid/README.md) and its [single-pad store update](../pulse-solid/src/App.tsx).
