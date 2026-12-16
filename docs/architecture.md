# From a native event to a view update

Foreign Views has two framework adapters and a shared host. [React](../packages/react) reconciles JSX with a custom renderer. [Solid](../packages/solid) compiles JSX into reactive expressions. Both hand changes to [the core](../packages/core), which has no dependency on either framework. AppKit creates the macOS window. SwiftUI handles layout, drawing, keyboard focus, and accessibility.

## Follow a counter increment

1. A SwiftUI button emits its node ID and an event ID. The [native scheduler](../native/Sources/ForeignViewsNative/Scheduler.swift) copies any borrowed text and appends the event to a queue on the main thread.
2. The first pending event wakes the JavaScript worker. The worker calls `ui_step` to take a batch of events. Its FFI callback copies borrowed strings into JavaScript. The framework dispatches handlers after the native call returns, so it never reenters a Swift control setter.
3. The current `onPress` updates [React state](../examples/Counter.tsx) or a [Solid signal](../examples/SolidCounter.tsx). React reconciles the affected view tree. Solid reevaluates the expressions that read the signal.
4. [The shared host tree](../packages/core/tree.ts) tracks native instances by numeric ID. At flush time [the writer](../packages/core/wire.ts) packs changed properties and child ranges. Changing a JavaScript closure alone sends zero bytes.
5. The worker calls `ui_apply`. The [Swift reader](../native/Sources/ForeignViewsNative/Packet.swift) validates the packet and stages its changes before updating observable [elements](../native/Sources/ForeignViewsNative/Model.swift) on the main thread. The [SwiftUI renderer](../native/Sources/ForeignViewsNative/Renderer.swift) updates the label.

The first count change, from `0` to `1`, takes 20 bytes of packet data. Native text fields, switches, and sliders reflect input immediately. Accepting their new values in application state avoids an echo. Clamping or rejecting an edit produces a corrective patch. Removed targets ignore stale events.

A [direct binding](../packages/core/bindings.ts) can also drive a mounted text label. The core subscribes to the bound source, projects its current value, and patches just the changed fields. The renderer can flush this work at its next commit. A microtask drains pending updates from external sources that change independently of a render. A synchronous `batchBindings` flushes when its outermost call returns. The host releases the subscription when the binding changes or the label unmounts.

## The application and its worker

Call `launch` once from the entry point. The launcher loads [the native library](../packages/core/native.ts) and checks its protocol fingerprint. The main thread starts a Bun worker using the same entry file. Put side effects in the callback because top-level module code can run on both threads.

```ts
import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import App, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(App)));
```

For a compiled Solid entry, pass the component function to `runApp` from `@foreign-views/solid`. See [the Solid launcher](../apps/pulse-solid/main.ts) and [the compiler plugin](../packages/solid/compiler.ts).

| Where | Responsibilities |
| --- | --- |
| Main thread | Owns the AppKit window and menus, mounts an `NSHostingView`, applies native updates, processes input, and services display links, WebKit, and main-queue work. |
| Bun worker | Runs components, effects, timers, development watchers, event handlers, and packet encoding in the same process. |
| Shared interface | Window options cross once as JSON. The initial mount and later changes use typed packets. Events return through a C callback. |

[The launcher](../packages/core/scheduler.ts) uses a native wait for AppKit events. The idle wait is bounded so process signals and worker termination can also be serviced. A private Unix socket pair signals the worker when a batch is ready. Only a wake byte crosses this socket. The events themselves stay in memory. Native callbacks run on the thread that registered them.

Long JavaScript work can delay new state and input handlers while AppKit keeps servicing the display. Applying a large packet synchronously still occupies the main thread. If you call `openWindow` directly on the main thread without `launch`, the compatibility path shares the thread with Bun and limits idle waits to 16 ms. Prefer the launcher for the worker-based event loop.

Closing the window wakes the worker, unmounts the root, closes any development inspector, releases the callback, and ends the process. The current host supports one window per process.

## The wire format

The writer lends Swift a contiguous buffer for one `ui_apply` call. The reusable storage may change on the next commit. Swift copies strings, textures, and arrays that must outlive that call. The reader handles unaligned little-endian numbers and caps packets at 64 MiB and 500,000 commands.

| Part | Encoding |
| --- | --- |
| Header | 32-bit schema fingerprint, 32-bit command count |
| Create, opcode 1 | ID, kind byte, properties, counted child IDs. Children precede parents. |
| Patch, opcode 2 | ID and changed properties. The high bit on a field ID clears that property. |
| Splice, opcode 3 | Parent ID, first offset, removal count, and counted replacement IDs. Reorders reuse IDs. |
| Properties | One-byte count, then field ID and value pairs. The field determines the value type. |
| Values | One-byte booleans, 32-bit integers, 64-bit scalars, counted UTF-8, bytes, RGB integers, and Float32 arrays |
| Events | Node ID, event ID, two doubles, a borrowed UTF-8 pointer, and byte count through one C callback |

A four-byte text patch takes 23 bytes. The header takes eight, opcode and ID take five, property count and tag take two, length takes four, and the text takes four. A single contiguous splice skips the shared prefix and suffix. A full reorder still sends a range of IDs. The host tree stages accepted prop and child snapshots so a rejected update can be retried.

[The schema](../packages/core/schema.ts) defines the kinds, fields, event IDs, and fingerprint. Regenerate Swift types with `bun tools/schema.ts` and then rebuild the host. The decoder validates bounds, UTF-8, finite numbers, and child ownership before changing live elements.

## Development reload

[The development runner](../tools/dev.ts) selects the renderer from the target or TSX entry. Both paths keep the native window, runtime, and FFI callback alive across compatible edits.

- **React** uses [the Refresh transform](../tools/refresh.ts). Compatible component edits can preserve hook state. Changing a key, hook order, or component structure can remount views. Effects can rerun, so clean up subscriptions and timers.
- **Solid** uses [the Solid compiler](../packages/solid/compiler.ts) and [Solid Refresh](../packages/solid/tools/refresh.ts). Compatible JSX edits in named components can preserve signal state. Changing component logic, dependencies, or root identity can require a remount.
- **Selected values** can survive a development remount through `useHotState` or `createHotSignal`. The [session](../packages/core/session.ts) briefly captures live values by renderer, unique key, and version while applying a refresh. Ordinary unmounts release their registrations. [Try restoring a draft](session.md).
- **Errors** during syntax checks or module evaluation leave the last successful view running. Save the corrected file to retry. A rendering exception can reset the affected tree.
- **Graphics and web** update within their native hosts. Editing an imported shader rebuilds the Metal pipeline. A compiler error leaves the last successful pipeline drawing. Editing web markup reloads the page. A changed payload keeps the document alive.
- **Restart** the development command after changing the native package, SDK internals, or window options.

Use [the Inspector](inspector.md) to see affected native nodes and [the performance guide](performance.md) to separate JavaScript work from rendering cost. The [Pulse comparison](comparison.md) runs the same actions through both renderer implementations.
