# Glasswave

Build a native macOS window in React and TypeScript. Bun runs the components and hooks. A custom React renderer sends incremental binary updates through `bun:ffi` to SwiftUI. An app can also put a Metal canvas and an isolated WebKit page anywhere in the same tree.

| [Lumen](apps/lumen/App.tsx) · Metal art studio | [Relay](apps/relay/App.tsx) · Orbit simulator |
| --- | --- |
| ![Silk drift rendered by Lumen](docs/media/lumen.jpg) | ![Relay rendering 10,000 simulated satellites](docs/media/relay.jpg) |
| Edit a curve in WebKit, adjust native controls, drag the artwork and export a PNG. | Search and sort a catalog, star a satellite, rotate the globe and inspect a live chart. |

The previews are frames from the demos’ Metal shaders. [The original Glasswave demo](apps/glasswave/App.tsx) uses SwiftUI throughout, including its animated gradient and Liquid Glass controls.

## Run

Use macOS 26 or later, a Metal-capable Mac for the graphics demos, Xcode with the macOS 26 SDK or newer, and Bun. Tested on Apple silicon with Bun 1.4.5. From a fresh checkout, install the pinned project dependencies once.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run dev lumen
```

| Command | Result |
| --- | --- |
| `bun run dev` | Open Glasswave with Fast Refresh |
| `bun run dev lumen` or `bun run dev relay` | Edit a demo while its window stays open |
| `bun run start`, `bun run lumen`, `bun run relay` | Build and open a standalone local app |
| `bun run build:all` | Build Glasswave.app, Lumen.app and Relay.app in this directory |
| `bun run hybrid` | Open the earlier constructor-based SVG example |
| `bun run check` | Check generated code, TypeScript, renderer tests, Swift tests and offscreen Metal frames |
| `bun run check:refresh` | Open a temporary test window, edit its sources, check recovery and quit |
| `bun run bench` | Measure the old JSON path, current binary bridge and Relay workloads |

The standalone apps bundle Bun, the JS dependencies and the native library. The build uses local ad hoc signing. Distribution and notarization are separate steps.

## See the pieces work together

- **Glasswave** — Type your name and press Return. Increment the counter. In `apps/glasswave/App.tsx`, change the heading and save. The counter and the native window survive compatible edits.
- **Lumen** — Pause the scene and drag one of the five curve points. The web editor sends a value to React, which updates the Metal uniforms. Switch palettes to see React update the curve without reloading its document. The arrows cycle through four compositions. Export PNG saves the drawable at its current pixel dimensions, without the control overlay.
- **Relay** — Choose 10K, search for `Orion-1250`, press Return, star it and clear the search. Use the scope button to center the globe on it. Try Power and hover over the chart. The simulation uses synthetic satellites and telemetry. **Burst** keeps all matching React rows mounted and samples up to 512 rows every 125 ms. Clear any filters first for maximum load. Expect a brief pause when mounting all 10,000 rows. Turn Burst off to return to the windowed list.

## Write a native view

Run `bun run dev examples/Counter.tsx` and edit [this component](examples/Counter.tsx) while its window is running.

```tsx
import { useState } from "react";
import { Button, Text, VStack } from "glasswave";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}
```

The app entry exports a default component and window options. For a direct launch, see [main.ts](main.ts). There is no DOM in this counter. Its button is a SwiftUI button, and React owns the number.

## Learn more

Run `open docs/index.html` from the repo root for the searchable documentation site. The guides, examples, and API reference work offline.

- [How the renderer, refresh loop and FFI protocol work](docs/architecture.md)
- [Components, events, web messages and shader bindings](docs/sdk.md)
- [Measurements, methodology and limits](docs/performance.md)

This is a single-window macOS prototype. The SDK lives in [sdk/](sdk/) and the Swift package in [native/](native/). The private package name `glasswave` resolves locally in this checkout. React and its reconciler are pinned together because the host interface is version-sensitive.
