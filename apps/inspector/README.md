# Inspector

Inspector traces native input in local development windows. The viewer is read-only. This example enables labels for Pulse, including its window title.

![Inspector showing Lumen’s MetalView properties, view hierarchy and recent updates](../../docs/media/inspector-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run each command from the repository root in a separate terminal.

```sh
FOREIGN_VIEWS_INSPECT_LABELS=1 bun run dev pulse --inspect-sources
```

In Pulse, toggle **Coral** step 1, click **05**, mute **Mint** and set **Tempo** to 124. Then open Inspector in the second terminal.

```sh
bun run start inspector
```

To edit the viewer, use `bun run dev inspector` in the second terminal. Edit the **Read-only viewer** caption in [App.tsx](src/App.tsx) and save.

## Try it

1. Choose Pulse in the top bar and select **Tempo**. **Properties** shows 124 and the [JSX source](../pulse/src/App.tsx#L56).
2. Match the slider’s ID under **Input events** to the updates under **Recent changes**. One input changes both the slider and its text readout.

![Inspector showing slider #10 at 124 BPM and both property updates in commit #5](../../docs/media/inspector-trace-window.jpg)

## Source

- [App.tsx](src/App.tsx) discovers running targets and manages the selection.
- [Hierarchy.tsx](src/Hierarchy.tsx) displays the tree and selected properties.
- [Activity.tsx](src/Activity.tsx) pairs events with commit numbers and packet sizes.
