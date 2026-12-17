# Combine AppKit, SwiftUI and Metal

Run `bun run dev scope` or `bun run start scope`. [Scope](../apps/scope/src/App.ts) draws a mathematically generated torus knot with 19 colored strands. Pick a preset, drag the surface, change the palette and adjust ribbon width. Space pauses the clock. ⌘0 centers the view. ⇧⌘S opens the PNG save dialog.

![Scope with a trefoil in the Iris palette](media/scope-window.jpg)

## Who owns each part?

| Part of Scope | Native object | Responsibilities |
| --- | --- | --- |
| Root and sidebar | NSSplitView, NSStackView and NSTableView | AppKit lays out panes and owns selection, scrolling and keyboard navigation. |
| Controls | NSHostingView containing SwiftUI stacks | SwiftUI sizes its descendants, renders the glass buttons, slider and toggle, and responds to observable state. |
| Palette | NSSegmentedControl inside NSViewRepresentable | An AppKit control participates in the hosted SwiftUI layout. |
| Artwork | MTKView and a retained Metal delegate | The GPU draws a [shader](../apps/scope/src/knot.metal). Native input updates rotation even when the animation is paused. |

The speed popover and grid color well are [app-owned modules](modules.md), defined outside the SDK. Click **1×** to choose a rate or the swatch to change grid color.

A parent owns its child’s outer bounds. An AppKit parent uses constraints and a SwiftUI parent proposes sizes. Foreign Views bridges at the boundary between them. A continuous SwiftUI subtree under AppKit uses one hosting view. Use an explicit size or a flexible layout for views that have no intrinsic size, such as scrollable tables.

## A mixed screen

```ts
import { column, NSButton, runApp } from "@foreign-views/appkit";
import { HStack, Text } from "@foreign-views/swiftui";

runApp({ title: "Mixed", width: 380, height: 220 }, () => {
  const message = new Text("Ready");
  const button = new NSButton({
    title: "Confirm", onPress: () => message.setText("Confirmed"),
  });
  const controls = new HStack([message, button], { spacing: 12 });
  return column([controls.padding(12).glass()], { padding: 40 });
});
```

The outer column is AppKit, the horizontal stack is SwiftUI, and the button is AppKit again. Pass `host: "swiftui"` in window options to start in a SwiftUI root. React and Solid default to that root.

`@foreign-views/swiftui` exposes the built-in SwiftUI components as typed constructors. Use `modifier(style)`, `padding(n)`, `background(rgb, radius?)`, `opacity(value)` and `glass(shape?)` for ordered style layers. Each call wraps its child in one SwiftUI stack. `text.padding(8).background(0x124777)` paints the padding too. Reversing the calls leaves the padding outside the painted area. This mapping covers the SDK’s styles and does not attempt to reproduce arbitrary Swift generics or every SwiftUI modifier.

## Accessibility across hosts

To name a group without losing the actions of individual controls, use `accessibilityGroup: true` and `accessible: "Start color"` on a SwiftUI stack. Use `accessibilityHidden: true` on a decorative shape or a second copy of a value that a slider already announces. The view still participates in layout. Keep labels on the controls themselves and leave interactive descendants visible to assistive technology.

[Swatchbook](embedded.md) implements the same two groups in [React](../apps/swatchbook/src/panels/React.tsx), [Solid](../apps/swatchbook/src/panels/Solid.tsx) and [plain TypeScript](../apps/swatchbook/src/panels/AppKit.ts). Each group exposes one hex value, a rotate button and three editable sliders. [AppKit stacks](appkit.md#lifetime-and-layout) take accessibility labels through `layout`.

## Native frame ownership

[Scope’s TypeScript model](../apps/scope/src/model.ts) makes one immutable particle buffer. A preset change updates a small uniform array. The [Metal wrapper](../packages/metal/src/index.ts) provides `play()`, `pause()`, `center()`, `reset()` and `savePNG()`. Only subscribed events cross back. Scope listens to `onDragEnd` and lets the native delegate handle intermediate positions. See [Metal interaction](metal.md) for the shader layout.

Run `bun run check native` to launch both host configurations. The worker waits for an actual Metal frame-rate report before it changes a label and pauses the clock in one commit. [Native tests](../packages/native/Tests/ForeignViewsNativeTests/HybridTests.swift) check identity and teardown. [App tests](../apps/scope/tests/App.test.ts) check that ordinary edits do not retransmit particle, shader or table data.
