# Lumen

Lumen lets you shape animated ribbons of light across four compositions, then save a single frame as a PNG.

![Lumen showing Silk drift in the Solar flare palette beside sliders and a five-point flow curve](../../docs/media/lumen-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root on a Mac with Metal support.

```sh
bun run start lumen
```

For live edits, run `bun run dev lumen`. Edit the **Palette** heading in [App.tsx](src/App.tsx) and save.

## Try it

- Press Space to pause **Silk drift**. Drag the middle point of **Flow curve** upward to widen the ribbons near the center.
- Drag the artwork to reposition it. Press ⌘0 to center it again while keeping your curve edits.
- Select the second palette, **Lagoon**, then press ⇧⌘S to save just the artwork in blue and green.

## Source

- [App.tsx](src/App.tsx) connects the React controls to Metal and WebKit.
- [curve.html](src/curve.html) draws the editable curve and sends point changes to React.
- [silk.metal](src/silk.metal) uses those same five points to shape the ribbons.
