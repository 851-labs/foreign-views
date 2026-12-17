import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Architecture() {
  return (
    <article id="architecture">
      <h1>Architecture</h1>
      <p>In a <GuideLink id="embedded">Swift-owned app</GuideLink> each panel has an isolated JavaScriptCore context. The same native controls and binary validation run on the main actor. The rest of this section describes the Bun window.</p>
      <p>A Bun worker runs the TypeScript builder, React reconciler or Solid computations. The shared core translates view changes into binary commands. On the main thread AppKit hosts the window and the native frameworks render their views.</p>
      <h2 id="ffi">The FFI boundary</h2>
      <p>A foreign function interface, or FFI, lets TypeScript call functions in a native library. <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/native.ts">The Bun adapter</a> loads <code>libForeignViewsNative.dylib</code>, checks the protocol version, and registers a callback. The two runtimes share one process.</p>
      <p>The host receives window settings once as JSON. The initial view tree and later changes travel in binary packets. A native module can include a small JSON configuration and a separate binary buffer within that packet. Embedded WebKit pages have a separate string message channel.</p>
      <h2 id="button-event">Follow a button press</h2>
      <p>To trace an <code>NSButton</code>, start in <a href="https://github.com/851-labs/foreign-views/blob/main/packages/appkit/src/controls.ts#L55-L61"><code>packages/appkit</code></a>. Its TypeScript constructor accepts a <code>title</code> and an <code>onPress</code> handler. <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/modules.ts#L200-L257"><code>packages/core</code></a> encodes the title and keeps the handler in JavaScript. In <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Sources/ForeignViewsNative/AppKitControls.swift#L56-L83"><code>packages/native</code></a>, Swift’s <code>ButtonControl</code> sets the AppKit button’s title and emits <code>onPress</code> when the button fires.</p>
      <ol>
        <li>A native button emits an event with its native node ID. The main thread queues the event and wakes the worker.</li>
        <li>The worker takes a batch of pending events. The renderer finds the current <code>onPress</code> handler and calls it after the native call returns.</li>
        <li>The handler writes a view property, updates React state or sets a Solid signal. The core compares affected properties and child ranges with their last accepted values.</li>
        <li>The writer sends a patch for the changed label. Swift validates the packet and updates the observable model on the main thread. The relevant AppKit or SwiftUI view redraws the label.</li>
      </ol>
      <p>Changing a handler alone sends no view data. Stable keys let rows retain their identities when they move.</p>
      <h2 id="packets">Binary packets</h2>
      <p>The writer sends an eight-byte header with the schema fingerprint and command count, followed by operations to create nodes, patch properties, splice children or invoke native commands. The reader validates bounds, strings, numbers, and ownership before applying a packet.</p>
      <p>Bun lends Swift the buffer for the duration of <code>ui_apply</code>. Swift copies values that must outlive that call. Packets are limited to 64 MiB and 500,000 commands.</p>
      <p>Try the <GuideLink id="counter">counter</GuideLink>. Each press changes one string property. The header, command, property tag and length take 19 bytes together. The SwiftUI label sends a single digit for 20 bytes in total. At 10, it sends two digits for 21 bytes. The AppKit label keeps text, font size and weight together in its <code>nativeConfig</code> field. Its packets grow from 57 to 58 bytes. The same native views stay mounted.</p>
      <p><code>bun run check:docs</code> verifies all ten presses in each window. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/architecture.md#a-button-press-in-bytes">packet breakdown</a>.</p>
      <h2 id="core-test">Try the core without a window</h2>
      <p>Save this code as <code>Packets.ts</code> in the repository root to see the core encode a label and then patch it. A callback receives each binary packet. No framework or window is required.</p>
      <Snippet file="Packets.ts">{`import { HostTree, Instance } from "@foreign-views/core";

const sizes: number[] = [];
const tree = new HostTree(
  bytes => sizes.push(bytes.byteLength),
  error => { throw error; },
);
const label = new Instance(tree, "text", { children: "0" });
tree.root.add(label);
tree.flush();
label.update({ children: "1" });
tree.flush();
console.log(sizes);`}</Snippet>
      <Snippet>{`bun Packets.ts`}</Snippet>
      <p>Expect <code>[46, 20]</code>. The first packet creates a label and inserts it into the root. The 20-byte patch changes its text from 0 to 1. If your callback needs the bytes after it returns, keep a copy with <code>bytes.slice()</code>. The writer reuses the underlying buffer.</p>
      <h2 id="event-loop">The worker and event loop</h2>
      <p><code>launch</code> gives the main thread to <code>NSApplication.run()</code>. AppKit schedules layout and display, including SwiftUI animations. In the default run loop mode it yields to the launcher every 500 ms to check signals and worker exits.</p>
      <p>A Bun worker runs application code, timers and file watchers. As soon as native input arrives, a byte on a private socket wakes the worker. Event data stays in memory and the worker drains it in batches. The worker can update the UI while the main thread is inside AppKit’s loop.</p>
      <p>Heavy JavaScript can delay state updates while native drawing continues. A synchronous commit still requires main-thread work. Opening a window directly on the main thread without the launcher uses a compatibility loop that shares time with Bun.</p>
      <h2 id="extend">Add a native view</h2>
      <p>Use a <GuideLink id="native-modules">native module</GuideLink> for an app-owned API. For a new built-in primitive, add its shared types and kind in <code>packages/core/src/components.ts</code> and its fields in <code>packages/core/src/schema.ts</code>. Export it from each renderer. Run <code>bun tools/schema.ts</code>, add the Swift rendering and events, run <code>bun run check</code>, then restart the development runner.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/react/src/reconciler.ts">React renderer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/solid/src/renderer.ts">Solid renderer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/wire.ts">Writer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Sources/ForeignViewsNative/Packet.swift">Reader</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Sources/ForeignViewsNative/Renderer.swift">SwiftUI renderer</a></p>
    </article>
  );
}
