# Tidepool

Tidepool charts a day of simulated tides at three fictional harbors. TypeScript generates the readings and a custom Swift Charts view handles the moving cursor.

![Tidepool showing a rising tide at Cypress Cove, a coastal sunset and four high and low tide cards](../../docs/media/tidepool-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root.

```sh
bun run start tidepool
```

For live edits, run `bun run dev tidepool`. Change the **Simulated tides** caption in [App.ts](src/App.ts) and save.

## Try it

- Drag across the chart. The orange marker snaps to the nearest quarter hour and the readout shows the water level and direction.
- At Cypress Cove, click the first **Low tide** card, then choose **ft**. The reading changes from 0.64 m to 2.11 ft.
- Press **⌘2** to switch to Driftwood Bay. The curve and tide cards change while the selected time and units stay the same.

## Source

- [App.ts](src/App.ts) connects the harbor menu, unit switch and tide cards.
- [model.ts](src/model.ts) generates 97 samples and finds the highs and lows.
- [TidePlot.swift](src/native/TidePlot.swift) handles dragging and arrow keys.
- [Headlands.swift](src/native/Headlands.swift) draws the landscape with SwiftUI Canvas.
