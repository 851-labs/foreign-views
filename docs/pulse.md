# Pulse walkthrough

Pulse is a silent light sequencer. Four colored bars beside the title show the lights at the current step. Both renderers start on step 01 at 108 BPM with 24 of 64 pads lit.

After [setup](../README.md#set-up-the-sdk), run each version in a separate terminal from the repository root. `bun run start` opens the React version by default. The two windows use the same [score](../apps/pulse/src/model.ts) and keep their edits and clocks independent.

| Renderer | Edit with live updates | Build and open | Source |
| --- | --- | --- | --- |
| React | `bun run dev pulse` | `bun run start pulse` | [App.tsx](../apps/pulse/src/App.tsx) |
| Solid | `bun run dev pulse-solid` | `bun run start pulse-solid` | [App.tsx](../apps/pulse-solid/src/App.tsx) |

## Try the same edits in each window

1. Click the first Coral pad. The coral bar shrinks and the count falls to 23.
2. Click the eye beside Mint. Eight pads dim and the count falls to 15. Click again to restore them.
3. Click **05** to move the playhead. Press **Space** to play, drag the tempo slider and press **Space** again to pause. Each group of four columns lasts one beat.
4. **Shift** moves the pattern one step right, wrapping the last column to the first. **Clear** turns all pads off. **Reset** (⇧⌘R) restores the opening pattern, tempo, track visibility and playhead.

In either development window, edit the visible title in its `App.tsx` from `>Pulse</Text>` to `>Studio</Text>` and save. The title changes while your pattern, tempo and playhead stay in place. Undo the edit and save to restore the title.

## Compare the renderers

Trace a click from `Pad` to `togglePad` in each source file. React replaces one row and its pad array. Solid updates a single store path. Both send the resulting changes through the same binary bridge to SwiftUI.

For a live comparison with the [handwritten SwiftUI version](../benchmarks/pulse/Reference.swift), see [the window benchmarks](window-benchmarks.md#pulse).

Run `bun test ./apps/pulse/tests` to check the score and compare both native trees after edits. See [the renderer comparison](comparison.md) for the playback test, benchmark commands and measurement limits.
