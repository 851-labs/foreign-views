# Scope

Scope draws 16 torus knot presets with 19 colored strands. An AppKit table and SwiftUI controls share the window with a Metal canvas.

![Scope showing the Trefoil knot in cyan, pink and violet beside the preset list and ribbon width slider](../../docs/media/scope-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root on a Mac with Metal support.

```sh
bun run start scope
```

For live edits, run `bun run dev scope`. Rename the preset table’s **Ratio** column in [App.ts](src/App.ts) and save.

## Try it

- Select **Cinquefoil** in the sidebar. The knot changes shape and the toolbar shows a winding ratio of 2 to 5.
- Press Space to pause, then drag the knot to inspect a crossing. Increase **Ribbon width** to spread the strands apart.
- Turn **Grid** off, then choose a new color in the swatch beside it. The grid reappears in that color.

## Source

- [App.ts](src/App.ts) connects the preset table and controls to the canvas.
- [knot.metal](src/knot.metal) computes each strand’s position and color.
- [GridInk.swift](src/native/GridInk.swift) passes colors from the native macOS color well to TypeScript.
