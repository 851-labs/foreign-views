# Relay

Relay simulates up to 10,000 satellites orbiting Earth. It generates the catalog, orbits and telemetry locally.

![Relay showing Atlas-001 above a blue globe, with the satellite catalog on the left and a signal chart below](../../docs/media/relay-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root on a Mac with Metal support.

```sh
bun run start relay
```

For live edits, run `bun run dev relay`. Change the **Orbit simulator** subtitle in [App.tsx](src/App.tsx) and save.

## Try it

- Choose **10K**, press ⌘F, type `Orion-1250` and press Return. Its name appears above the globe and the **Orbit** panel shows its altitude and velocity.
- Drag the globe to rotate it. Click the crosshair beside the grid button to center the selected satellite.
- Switch from **Signal** to **Power** and move the pointer across the chart to read earlier values as percentages.

## Source

- [App.tsx](src/App.tsx) coordinates the camera, simulation clock and selection.
- [simulation.ts](src/simulation.ts) generates the catalog and calculates orbital positions.
- [orbit.metal](src/orbit.metal) renders Earth and the satellites.
- [chart.html](src/chart.html) draws the telemetry history in WebKit.
