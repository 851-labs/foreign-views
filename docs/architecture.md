# From a React state update to pixels

## Follow one button press

1. [The entry point](../main.ts) creates a React element and calls `runApp`. [The FFI adapter](../sdk/native.ts) opens the Swift dynamic library and checks its protocol fingerprint before registering a callback.
2. [The AppKit host](../native/Sources/GlassNative/Bridge.swift) creates an `NSWindow`, the application menus and an `NSHostingView`. One JSON string configures the window. The initial view hierarchy and all later view mutations use typed binary packets.
3. [React’s host configuration](../sdk/reconciler.ts) turns each native JSX tag into an instance. Function components, state, effects, closures and reconciliation stay in Bun. A number identifies each host instance. Stable React keys let a reordered item retain its identity.
4. [The host tree](../sdk/tree.ts) tracks which instances received props and which parents had child edits. At the end of a commit, [the writer](../sdk/wire.ts) packs only the changed native properties and child ranges. Swapping a JS handler alone sends zero bytes.
5. [Swift’s reader](../native/Sources/GlassNative/Packet.swift) validates the entire packet, stages its changes and then updates observable [elements](../native/Sources/GlassNative/Model.swift). [The renderer](../native/Sources/GlassNative/Renderer.swift) maps them to SwiftUI controls. SwiftUI owns layout, drawing, keyboard focus and accessibility.
6. A SwiftUI button invokes `Element.emit`. The Bun callback copies any borrowed string before returning. After AppKit finishes the event batch, the renderer uses the ID to call the current `onPress` closure. Calling `setCount` schedules another React commit. Only the changed label crosses back.

Native fields, switches and sliders reflect edits immediately. The host uses the native value as its comparison point. Accepting an edit avoids an echo. Clamping or rejecting it produces a corrective patch. Submit and press actions flush preceding edits first. Removed targets ignore stale events.

## The event loop

Bun owns the main thread. Every eight milliseconds the host pumps up to 64 pending AppKit events and calls `updateWindows`. Bun’s timers, React effects and hot reload remain available. A busy JS handler or a large synchronous commit can delay both AppKit and Metal. Closing the window unmounts React, releases the callback and ends the process.

## The wire format

The JS writer lends Swift a contiguous buffer for the duration of one `ui_apply` call. The reusable storage may change on the next commit. Swift copies strings, textures and arrays that must outlive that call. The reader handles unaligned little-endian numbers and caps packets at 64 MiB and 500,000 commands.

| Part | Encoding |
| --- | --- |
| Header | 32-bit schema fingerprint, 32-bit command count |
| Create, opcode 1 | ID, kind byte, properties, counted child IDs. Children precede parents. |
| Patch, opcode 2 | ID and changed properties. The high bit on a field ID clears that property. |
| Splice, opcode 3 | Parent ID, first offset, removal count and counted replacement IDs. Reorders reuse IDs. |
| Properties | One-byte count, then field ID and value pairs. The field determines the value type. |
| Values | One-byte booleans, 32-bit integers, 64-bit scalars, counted UTF-8, bytes, RGB integers and Float32 arrays |
| Events | Node ID, event ID, two doubles, a borrowed UTF-8 pointer and byte count, through one C callback |

A four-byte text patch takes 23 bytes. The header takes eight, opcode and ID take five, property count and tag take two, length takes four, and the text takes four. A single contiguous splice skips the shared prefix and suffix. A whole-list reorder still sends a range of IDs. The bridge stages accepted property and child snapshots on the JS side so a rejected update can be retried.

[sdk/schema.ts](../sdk/schema.ts) defines the kinds, fields, event IDs and fingerprint. Run `bun tools/schema.ts` to regenerate the Swift types, then rebuild. The decoder validates bounds, UTF-8, finite numbers and child ownership before changing live elements.

## Development reload

[The development runner](../tools/dev.ts) installs the React Refresh hook before loading the reconciler. It keeps Bun, the native window, the callback and the React root alive. [The compiler](../tools/refresh.ts) applies React Refresh’s Babel transform, bundles app modules with Bun, and leaves React and the SDK outside the replaceable bundle. It registers the replacement families after successful module evaluation.

- Compatible component edits preserve hook state. Changed hook order, keys or component structure can remount affected views. Effects can rerun. Keep timers and subscriptions in effects with cleanup.
- Syntax failures keep the previous UI live and display a diagnostic. Correcting the source triggers another attempt. An exception during React rendering can reset the affected component tree.
- Editing an imported shader rebuilds the Metal pipeline. A compiler error leaves the last successful pipeline drawing. Editing a web page reloads that page. Changing only its payload keeps its document alive.
- Restart the development command after changing the native package, SDK internals or window options. Swift source is compiled into the dynamic library.

## Why some data remains textual

Window setup runs once. Web content is already text, and each web component defines its own message format. The two demos use small payload strings for the chart and curve. The high-frequency UI commit path uses binary fields. See [measurements](performance.md) for the workloads that motivated the change.
