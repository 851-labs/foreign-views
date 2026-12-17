# Waveform

Waveform pairs native SwiftUI controls with a WebKit chart. Bun calculates 15 colored curves and sends them to the embedded view as local SVG. No JavaScript runs inside the page.

![Waveform with cyan and violet curves on a dark grid, Harmonics enabled and three cycles selected](../../docs/media/waveform-window.png)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root.

```sh
bun run start waveform
```

For live edits, run `bun run dev waveform`. Edit the **SwiftUI + WebKit** caption in [App.tsx](src/App.tsx) and save.

## Try it

- Turn off **Harmonics**. The smaller ripples disappear, leaving smooth waves.
- Click **+** once. The count changes from three cycles to four and the waves move closer together.
- Click **−** until the label reads **1 cycle**. Turn **Harmonics** back on to see the extra ripples across a single cycle.

## Source

- [main.ts](src/main.ts) launches the React app in a native window.
- [App.tsx](src/App.tsx) builds the SVG paths from the cycle count and toggle state.
- [App.test.tsx](tests/App.test.tsx) checks that the same web view receives chart updates and the count stays between one and nine.
