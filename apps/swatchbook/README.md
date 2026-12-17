# Swatchbook

Design a two-color gradient and copy it into a SwiftUI project. Swift draws the preview while two embedded TypeScript panels edit the start and end colors independently.

![Swatchbook showing the pink and orange Afterglow gradient at 24°, six presets and separate Start and End editors](../../docs/media/swatchbook-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this command from the repository root.

```sh
bun run start swatchbook
```

Rerun the command after editing a panel script. Bun bundles the scripts and the Swift app runs them with JavaScriptCore.

## Try it

1. With **Afterglow** selected, click **Rotate 30°** under **Start**. Its hue changes from 322° to 352° while **End** stays at 28°.
2. Switch from **TypeScript** to **React** or **Solid**. Both editors keep your colors.
3. Drag the dial to change the gradient angle. Press **⇧⌘C** to copy the SwiftUI `LinearGradient` with the new direction.

## Source

- [Swatchbook.swift](src/Swatchbook.swift) hosts the preview, presets and angle dial.
- [Editor.swift](src/Editor.swift) connects each `ForeignView` to a Swift binding.
- [AppKit.ts](src/panels/AppKit.ts) builds the **TypeScript** editor.
- [Palette.swift](src/Palette.swift) generates the SwiftUI code.
