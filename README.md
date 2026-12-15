# Glasswave

A small TypeScript API for building a native SwiftUI window with Bun. The default demo defines its entire screen in [main.ts](main.ts), including the animated mesh, Liquid Glass styles, controls, state, and actions. It creates no web views.

## Run

Use macOS 26 or later with Bun and Xcode 26 or later. There are no third-party packages to install.

```sh
git clone https://github.com/pondorasti/glasswave.git
cd glasswave
bun run start
```

| Command | Result |
| --- | --- |
| `bun run start` | Build and open the standalone, locally signed Glasswave.app |
| `bun run dev` | Run main.ts against a debug build of the native library |
| `bun run hybrid` | Launch a separate example with a local web chart and native controls |
| `bun run build` | Build the app without launching it |
| `bun test` | Test the TypeScript view tree, bindings and event dispatch |

Try typing a name and pressing Return, clicking the sparkles, changing the count, and switching the backdrop. The slider changes the demo percentage only. The clock at the bottom comes from a Bun timer.

## Write your own screen

Save this beside main.ts as `counter.ts`. Run `swift build --package-path native && bun counter.ts` from the project root.

```ts
import { runWindow, VStack, Text, Button } from "./ui";

let count = 0;
runWindow({ title: "Counter", width: 320, height: 240 }, () =>
  VStack([
    Text(String(count), { size: 42, weight: "bold", numeric: true }),
    Button("Increment", () => count++, { prominent: true }),
  ], { spacing: 14 })
);
```

Event handlers automatically request a fresh render. For a change from a timer or async task, call `refresh()` on the object returned by `runWindow`. Native input bindings update immediately while the next TypeScript render is pending.

## Where the rendering happens

1. [ui/views.ts](ui/views.ts) builds a tree of typed constructors. Each node gets an ID based on its position. Bun keeps event handlers in a map and sends only serializable values to Swift.
2. [ui/index.ts](ui/index.ts) loads a Swift dynamic library with `bun:ffi`. It passes UTF-8 JSON through a C-compatible interface and registers one callback for all native events.
3. [Bridge.swift](native/Sources/GlassNative/Bridge.swift) creates an AppKit window, handles the standard macOS menus and hosts SwiftUI. Bun processes batches of AppKit events on the main thread, leaving time for its own timers.
4. [Renderer.swift](native/Sources/GlassNative/Renderer.swift) maps each node kind to a SwiftUI view. SwiftUI animates the mesh locally using the motion parameters from TypeScript.
5. When a control emits an event, Bun calls the matching TypeScript handler. After the event batch, Bun sends the next tree. [Model.swift](native/Sources/GlassNative/Model.swift) reuses matching elements and only changes their observed properties or children when necessary.

## Mixing SwiftUI and WebKit

In [examples/hybrid.ts](examples/hybrid.ts), a SwiftUI vertical stack contains a native heading, a `WebView` and native controls. The chart is SVG in a local HTML document. Change the harmonics or cycle count and Bun generates a new SVG. The [WebKit adapter](native/Sources/GlassNative/LocalWebView.swift) keeps the same WKWebView and reloads its document only when the HTML changes. Page scripts are disabled. The page has no access to the native callback.

## Scope

This is a single-window prototype. Keep the root kind stable. Child identity follows position and kind, so reordering dynamic lists can move focus or local state. Updates send the whole description, which suits small screens. Composing existing primitives only requires TypeScript. Adding a new native primitive requires a matching Swift implementation. The hybrid example demonstrates native-to-web updates with trusted local markup, without a web-to-native event channel.
