# From a native event to a view update

Foreign Views has three ways to build a window. [Plain TypeScript](../packages/core/src/imperative.ts) owns view objects, [React](../packages/react) reconciles JSX and [Solid](../packages/solid) compiles JSX into reactive expressions. All three share [the host tree](../packages/core/src/tree.ts), packet encoder and Swift runtime. AppKit owns the window. Each framework handles layout, drawing, keyboard focus and accessibility for its controls.

Each toolkit provides [JSX entry points](sdk.md#choose-an-import) for both renderers. For example, the [React](../packages/swiftui/src/react.ts) and [Solid](../packages/swiftui/src/solid.ts) versions of `Button` use the same native tag. The renderer decides when a state change reaches the host tree.

## Who owns the window

A Bun application hands the main thread to AppKit and runs TypeScript on a worker. A [standalone JavaScriptCore build](standalone.md) runs the same entry on a private serial queue and links the Swift runtime into the executable. A [SwiftUI application](embedded.md) can keep its scenes and mount one or more independent TypeScript panels instead. Each panel uses a bundled script, a private JavaScriptCore context and a native tree. All three use the same TypeScript renderers and validate the same binary packets. Only the Bun host uses `bun:ffi`. See the [comparison](embedded.md#compare-the-hosts) for measured size, startup and input costs.

## How to add native API coverage

Match the binding to the responsibility macOS takes on. The three TypeScript renderers can share a single native implementation.

| What an app needs | Where the behavior belongs |
| --- | --- |
| A control with writable properties and a target-action callback | Pick the properties in the [AppKit catalog](modules.md#discover-appkit-controls). Generate the typed binding and compile just that declaration with the app. |
| A SwiftUI initializer, modifiers or child content | Use [SwiftUI declarations](modules.md#generate-a-swiftui-initializer) when the generator understands the types. Check availability and compile the combination against the local SDK. |
| Window ownership, focus, selection or controller lifetimes | Expose a reusable SDK component. [Window navigation](navigation.md) owns its AppKit controllers. The application supplies titles, children and event handlers. |
| A specialized view or service outside these contracts | Register an [app-owned module](modules.md#build-a-new-module) and call it from any renderer. This can ship independently of an SDK release. |

For example, macOS positions the toolbar, tracks each split divider and controls overflow. [Mail](../apps/mail/src/controls.tsx) decides what Reply means and when it is enabled. The same toolbar can run a file browser without any knowledge of messages. Keep this distinction when adding commands or events to the SDK.

Give each optional feature a distinct runtime import. Map its path to a compile flag in [native features](../tools/cli/release/native-features.ts) and guard its implementation and registration together. [Graph tests](../tools/tests/native-features.test.ts) check what survives bundling through each public renderer. Verify [signed host symbols](../tools/check/release/bundles.ts), [size](standalone.md#what-ships-in-the-app) and live edits. Type declarations add no runtime code, while shared schemas and built-in registrations can still affect every app.

## Follow an AppKit update

[Logbook](../apps/logbook/src/App.ts) creates an AppKit split view with a table and an editor. TypeScript owns handles. The Swift [projection](../packages/native/src/ForeignViewsNative/AppKitHost.swift) retains native objects and connects children when their parent changes. The worker supplies the initial table bytes and can [edit rows by key](appkit.md#edit-by-key). AppKit supplies cells synchronously from its own data, reuses rows as the user scrolls and reports selection by key. [Text controls](appkit.md#native-text-edits) number committed edits so an older response cannot overwrite newer input.

A [registry](../packages/native/src/ForeignViewsNative/Registry.swift) creates both built-in AppKit controls and [app-defined components](modules.md). The same extension kind carries a versioned type ID, a small JSON configuration and optional binary data. Generated interfaces carry a fingerprint checked before native updates. A factory prepares an update during packet validation. A rejected packet cannot change the live controls. After acceptance, Swift applies updates, adjusts children and disconnects removed objects.

[Scope](hybrid.md) shows both hosting directions. When AppKit owns the parent it embeds a SwiftUI subtree with one `NSHostingView`. SwiftUI embeds an AppKit child with `NSViewRepresentable`. A SwiftUI component added from an app module shares its SwiftUI parent’s environment. [Named slots](modules.md#named-swiftui-slots) preserve separate identities for content in different parts of a native view.

## Follow a counter increment

1. A SwiftUI button emits its node ID and an event ID. The [native scheduler](../packages/native/src/ForeignViewsNative/Scheduler.swift) copies any borrowed text and appends the event to a queue on the main thread.
2. The first pending event wakes the JavaScript worker. The worker calls `ui_step` to take a batch of events. Its FFI callback copies borrowed strings into JavaScript. The framework dispatches handlers after the native call returns, so it never reenters a Swift control setter.
3. The current `onPress` updates [React state](sdk.md#react-counter) or a [Solid signal](sdk.md#solid-counter). React reconciles the affected view tree. Solid reevaluates the expressions that read the signal.
4. [The shared host tree](../packages/core/src/tree.ts) tracks native instances by numeric ID. At flush time [the writer](../packages/core/src/wire.ts) packs changed properties and child ranges. Changing a JavaScript closure alone sends zero bytes.
5. The worker calls `ui_apply`. The [Swift reader](../packages/native/src/ForeignViewsNative/Packet.swift) validates the packet and stages its changes before updating observable [elements](../packages/native/src/ForeignViewsNative/Model.swift) on the main thread. The [SwiftUI renderer](../packages/native/src/ForeignViewsNative/Renderer.swift) updates the label.

In these JSX counters the first change, from `0` to `1`, takes 20 bytes of packet data. Native text fields, switches, and sliders reflect input immediately. Accepting their new values in application state avoids an echo. Clamping or rejecting an edit produces a corrective patch. Removed targets ignore stale events.

A [direct binding](../packages/core/src/bindings.ts) can also drive a mounted text label. The core subscribes to the bound source, projects its current value, and patches just the changed fields. The renderer can flush this work at its next commit. A microtask drains pending updates from external sources that change independently of a render. A synchronous `batchBindings` flushes when its outermost call returns. The host releases the subscription when the binding changes or the label unmounts.

## The Bun application and its worker

The [AppKit entry point](../packages/appkit/src/index.ts) calls `launch` for you in `runApp`. For JSX apps, call `launch` once from the entry point. With the default runtime, the launcher loads [the native library](../packages/core/src/native.ts) and checks its protocol fingerprint. The main thread starts a Bun worker using the same entry file. Put side effects in the callback because top-level module code can run on both threads.

```ts
import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import App, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(App)));
```

For a compiled Solid entry, pass the component function to `runApp` from `@foreign-views/solid`. See [the Solid launcher](../apps/pulse-solid/src/main.ts) and [the compiler plugin](../packages/solid/src/compiler.ts).

| Where | Responsibilities |
| --- | --- |
| Main thread | Owns the AppKit window and menus, mounts AppKit or SwiftUI content, applies native updates, processes input, and services display links, WebKit, and main-queue work. |
| Bun worker | Runs components, effects, timers, development watchers, event handlers, and packet encoding in the same process. |
| Shared interface | Window options cross once as JSON. The initial mount and later changes use typed packets. Events return through a C callback. |

[The launcher](../packages/core/src/scheduler.ts) lets [AppKit run the event loop](https://developer.apple.com/documentation/appkit/nsapplication/run()) on the main thread. AppKit schedules layout, animation and display. [The native scheduler](../packages/native/src/ForeignViewsNative/Scheduler.swift) yields to the launcher every 500 ms in the default run loop mode so Bun can handle process signals and worker termination. It calls [stop](https://developer.apple.com/documentation/appkit/nsapplication/stop(_:)) and posts a wake event for an idle window. The timer stays out of tracking and modal loops. Only the first run finishes launching the application.

Input reaches the worker independently of that timer. A private Unix socket pair signals the worker when a batch is ready. Only a wake byte crosses this socket. The events themselves stay in memory. Native callbacks run on the thread that registered them.

Long JavaScript work can delay new state and input handlers while AppKit keeps servicing the display. Applying a large packet synchronously still occupies the main thread. If you call `openWindow` directly on the main thread without `launch`, the compatibility path shares the thread with Bun and limits idle waits to 16 ms. Prefer the launcher for the worker-based event loop.

Closing the window wakes the worker, unmounts the root, closes any development inspector, releases the callback and ends the process. The Bun host supports one window per process.

### What happens on Quit

A [system Quit request](https://developer.apple.com/documentation/appkit/nsapplication/terminate(_:)) can arrive while AppKit is handling a main-queue callback. The host asks AppKit to wait for the renderer. AppKit then uses its modal run loop until the host replies. Queueing final work behind the original callback would block both sides.

The [scheduler](../packages/native/src/ForeignViewsNative/Scheduler.swift) sends synchronous window operations to the main thread in both common and modal modes. The Bun worker and the standalone JavaScriptCore queue can finish the last commit during Quit. The [main-thread Bun path](../packages/core/src/runtime.ts) runs its own unmount callback synchronously and returns to Swift for final cleanup. That callback is registered only by the thread that runs it. Swift-owned panels leave application termination to the enclosing Swift app.

The [lifetime check](../tools/check/native/loop.ts) exercises closing a window, quitting from a run loop event and quitting inside a queued callback. Each responsive window must complete three edits, preserve focus through a resize and commit an empty root before exiting. A Bun worker stuck in user code gets two seconds before the host releases the native hierarchy and allows termination. JavaScript cleanup cannot be guaranteed if the worker is stuck.

## The wire format

The writer lends Swift a contiguous buffer for one `ui_apply` call. The reusable storage may change on the next commit. Swift copies strings, textures, and arrays that must outlive that call. The reader handles unaligned little-endian numbers and caps packets at 64 MiB and 500,000 commands.

| Part | Encoding |
| --- | --- |
| Header | 32-bit schema fingerprint, 32-bit command count |
| Create, opcode 1 | ID, kind byte, properties, counted child IDs. Children precede parents. |
| Patch, opcode 2 | ID and changed properties. The high bit on a field ID clears that property. |
| Splice, opcode 3 | Parent ID, first offset, removal count, and counted replacement IDs. Reorders reuse IDs. |
| Invoke, opcode 4 | Mounted ID and counted UTF-8 request with a declared command name and optional scalar, record or array argument. Maximum 64 KiB. |
| Properties | One-byte count, then field ID and value pairs. The field determines the value type. |
| Values | One-byte booleans, 32-bit integers, 64-bit scalars, counted UTF-8, bytes, RGB integers, and Float32 arrays |
| Events | Node ID, event ID, two doubles, a borrowed UTF-8 pointer, and byte count through one C callback |

A four-byte text patch takes 23 bytes. The header takes eight, opcode and ID take five, property count and tag take two, length takes four, and the text takes four. A single contiguous splice skips the shared prefix and suffix. A full reorder still sends a range of IDs. The host tree stages accepted prop and child snapshots so a rejected update can be retried. [Commands](modules.md#native-commands) run once after validation and are discarded on rejection.

[The schema](../packages/core/src/schema.ts) defines the kinds, fields, event IDs, and fingerprint. Regenerate Swift types with `bun tools/cli/schema.ts` and then rebuild the host. The decoder validates bounds, UTF-8, finite numbers, and child ownership before changing live elements.

### A button press in bytes

In the [three counter examples](sdk.md#run-the-same-counter), a press updates one property on an existing node. A string patch uses 19 bytes before the value. The [window check](../tools/check/docs.ts) presses the button ten times in each implementation and checks the outgoing size at each step.

| Counter | Changed field | Value at 10 | 0 → 1 | 9 → 10 |
| --- | --- | --- | ---: | ---: |
| AppKit | `nativeConfig` | `{"text":"10","size":40,"weight":"bold"}` | 57 bytes | 58 bytes |
| React or Solid with SwiftUI | `text` | `10` | 20 bytes | 21 bytes |

An AppKit label is a registered component. Its small configuration record occupies a single field in the binary update. A SwiftUI text node has a dedicated string field, so the style stays in Swift. The extra digit costs one byte in both cases. The totals exclude the button event traveling in the other direction.

## Development reload

[The development runner](../tools/cli/dev.ts) selects an adapter from the target or entry file. All three keep the native window, runtime, and FFI callback alive across compatible edits.

- **Plain TypeScript** rebuilds the window contents on each save. `createHotState` transfers selected cloneable values and `onHotDispose` releases subscriptions. A failed candidate leaves the previously installed root active. See the [development guide](session.md#plain-typescript-and-appkit).
- **React** uses [the Refresh transform](../tools/cli/refresh.ts). Compatible component edits can preserve hook state. Changing a key, hook order, or component structure can remount views. Effects can rerun, so clean up subscriptions and timers.
- **Solid** uses [the Solid compiler](../packages/solid/src/compiler.ts) and [Solid Refresh](../packages/solid/src/refresh.ts). Compatible JSX edits in named components can preserve signal state. Changing component logic, dependencies, or root identity can require a remount.
- **Selected values** can survive a development remount through `useHotState` or `createHotSignal`. The [session](../packages/core/src/session.ts) briefly captures live values by renderer, unique key, and version while applying a refresh. Ordinary unmounts release their registrations. [Try restoring a draft](session.md).
- **Errors** during syntax checks or module evaluation leave the last successful view running. Save the corrected file to retry. A rendering exception can reset the affected tree.
- **Graphics and web** update within their native hosts. Editing an imported shader rebuilds the Metal pipeline. A compiler error leaves the last successful pipeline drawing. Editing web markup reloads the page. A changed payload keeps the document alive.
- **Restart** the development command after changing the native package, SDK internals, or window options.

Use [the Inspector](inspector.md) to see affected native nodes and [the performance guide](performance.md) to separate JavaScript work from rendering cost. The [Pulse comparison](comparison.md) runs the same actions through both renderer implementations.
