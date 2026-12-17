# Native interaction in MetalView

[Open Lumen](../apps/lumen/src/App.tsx) with `bun run dev lumen`. Press Space to pause, then drag the artwork. The ribbons follow the pointer while the animation stays still. Press ⌘0 to center the artwork and keep the current frame, palette and flow curve. Press ⇧⌘S to export just the artwork at the drawable’s pixel dimensions.

To edit the flow curve with the keyboard, focus a control point and use ↑ or ↓ to change its height by one percentage point. Hold Shift for ten-point steps. Home and End select the minimum and maximum.

## Follow a pointer in a shader

The view starts with `f.pointer` at `(0.5, 0.5)`. A press, drag or release writes a new position in the same coordinates as `v.uv`. The top left is `(0, 0)` and the bottom right is `(1, 1)`. Dragging past an edge clamps the position to that edge. The last position stays in place after release.

```tsx
import { useState } from "react";
import { MetalView } from "@foreign-views/metal/react";
import { Button, VStack } from "@foreign-views/swiftui/react";

const shader = `
fragment float4 fvFragment(FVVertex v [[stage_in]], constant FVFrame &f [[buffer(0)]]) {
    float2 offset = (v.uv - f.pointer) * f.size;
    float glow = exp(-dot(offset, offset) / 20000.0);
    float3 rgb = float3(0.04, 0.03, 0.12) + glow * float3(0.25, 0.80, 0.85);
    return float4(rgb, 1.0);
}`;

export default function Spotlight() {
  const [center, setCenter] = useState(0);
  return <VStack fill grow>
    <MetalView shader={shader} paused fill grow interactionReset={center} />
    <Button label="Center" onPress={() => setCenter(n => n + 1)} />
  </VStack>;
}
```

The [native view](../packages/native/src/ForeignViewsNative/MetalSurface.swift) updates frame buffer 0 directly. No pointer events cross into JavaScript unless you supply a handler. Paused surfaces redraw on input, prop edits, resize and export. During those redraws `f.time` and `f.frame` stay fixed and `f.delta` is zero.

| Prop | Behavior |
| --- | --- |
| `onDrag` | Receives `{x, y, dx, dy}` on press and movement. The press has zero deltas. |
| `onDragEnd` | Receives `{x, y}` once on release. Use it alone to save the final position without handling every movement. |
| `interactionReset` | Change this integer to center the pointer and restore the supplied orbit angles, preserving the clock. |
| `reset` | Change this integer to reset interaction, elapsed time and frame number together. |

## Rotate a camera

[Relay](../apps/relay/src/App.tsx) uses `orbitOffset={5}` so its [fragment and point vertex functions](../apps/relay/src/orbit.metal) see the same camera. Place the initial yaw and pitch in two consecutive uniforms, in radians.

```tsx
<MetalView shader={shader} uniforms={cameraData} orbitOffset={5}
  interactionReset={cameraRevision} particles={fleet} texture={world}
  paused={!playing} fill grow />
```

Read the live angles from `f.params[5]` and `f.params[6]`. Dragging one view width to the right subtracts a full turn of yaw. Dragging one view height down adds π radians of pitch, clamped to ±π/2. A new press starts from the current angles.

The offset must be an integer from 0 through 14, with both initial values present. The native camera updates those two slots in `FVFrame.params` only. Fragment buffer 1 still holds the original uniform array. This keeps the uniform, point and texture resources reusable during a drag.

Changing the two source angles or the offset sets a new camera pose. Other edits, including a zoom change, preserve the drag. Increment `interactionReset` when a Center button should return to the same target again. Each mounted surface maintains its own interaction state.

## Check the behavior

Run `bun test ./apps/lumen/tests ./packages/react/tests/metal.test.ts ./packages/core/tests/metal.test.ts` to check Metal parameters, callback subscriptions and the absence of React commits during a simulated Lumen drag. The [Swift tests](../packages/native/Tests/ForeignViewsNativeTests/PointerTests.swift) cover coordinate conversion, callback delivery, camera limits, unrelated edits and both reset paths. Run `bun run check` to include the offscreen GPU renders.
