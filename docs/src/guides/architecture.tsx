import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Architecture() {
  return (
    <article id="architecture">
      <h1>How it works</h1>
      <p>When you press the button in <GuideLink id="counter">your first app</GuideLink>, macOS sends a click to TypeScript. Your handler changes the count and macOS redraws the label. The window and both controls stay in place.</p>

      <h2 id="button-event">Follow a button press</h2>
      <p>In development, AppKit owns the window on the main thread. A Bun worker runs your TypeScript in the same process.</p>
      <ol>
        <li>The native button sends an event with its node ID. The main thread queues the event and wakes the worker.</li>
        <li>The worker collects pending events and calls the current <GuideLink id="api-components-button--onPress"><code>onPress</code></GuideLink> handler once the native call returns.</li>
        <li>The handler writes a label property in <GuideLink id="appkit">TypeScript with AppKit</GuideLink>, updates state in <GuideLink id="react">React</GuideLink> or sets a signal in <GuideLink id="solid">Solid</GuideLink>.</li>
        <li>The shared core sends Swift a binary packet containing one change. Swift validates it on the main thread and updates the existing label.</li>
      </ol>
      <p>To trace an AppKit button in the source, start with <a href="https://github.com/851-labs/foreign-views/blob/main/packages/appkit/src/controls.ts#L55-L61"><code>NSButton</code></a>. The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/modules.ts#L200-L257">core encoder</a> sends the title and keeps the handler in JavaScript. Swift’s <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/AppKitControls.swift#L56-L83"><code>ButtonControl</code></a> applies the title and emits <code>onPress</code> for a click.</p>

      <h2 id="native-toolkits">Choose imports for a native view</h2>
      <p>The toolkit determines which native view you create. The renderer connects your framework’s state to that view. In the <GuideLink id="counter-react">React counter</GuideLink>, <code>{`<VStack spacing={18}>`}</code> creates a <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/Renderer.swift#L91-L92">SwiftUI stack</a>. Switching to <GuideLink id="counter-solid">Solid</GuideLink> changes how the label updates. SwiftUI still lays out the children 18 points apart.</p>

      <h3 id="toolkit-imports">Import JSX from the toolkit</h3>
      <p>Choose the package for each control and use the same framework suffix throughout the file.</p>
      <ul>
        <li>For <code>VStack</code>, <code>Button</code>, <code>List</code> or <code>WebView</code>, use <GuideLink id="api-packages-swiftui-react"><code>@foreign-views/swiftui/react</code></GuideLink> or <GuideLink id="api-packages-swiftui-solid"><code>@foreign-views/swiftui/solid</code></GuideLink>.</li>
        <li>For <code>SplitView</code>, <code>Sidebar</code> or <code>Toolbar</code>, use <GuideLink id="api-packages-appkit-react"><code>@foreign-views/appkit/react</code></GuideLink> or <GuideLink id="api-packages-appkit-solid"><code>@foreign-views/appkit/solid</code></GuideLink>.</li>
        <li>For <code>MetalView</code>, use <GuideLink id="api-packages-metal-react"><code>@foreign-views/metal/react</code></GuideLink> or <GuideLink id="api-packages-metal-solid"><code>@foreign-views/metal/solid</code></GuideLink>.</li>
      </ul>
      <p>Try <GuideLink id="window-toolbar">putting a search field in a toolbar</GuideLink>. The field comes from the SwiftUI package and the toolbar comes from AppKit. Both can read the same state.</p>
      <p>For shared types, import <GuideLink id="api-packages-core--Style"><code>Style</code></GuideLink> from <code>@foreign-views/core</code>. Import <GuideLink id="api-packages-metal--MetalProps"><code>MetalProps</code></GuideLink> from <code>@foreign-views/metal</code> and <GuideLink id="api-packages-swiftui--WebProps"><code>WebProps</code></GuideLink> or <GuideLink id="api-packages-swiftui--Wave"><code>Wave</code></GuideLink> from <code>@foreign-views/swiftui</code>.</p>

      <h3 id="renderer-imports">Mount the app with one renderer</h3>
      <p>The development runner mounts your default export. When you <GuideLink id="run-app">write your own entry</GuideLink>, import <code>runApp</code> from <GuideLink id="api-packages-react--runApp"><code>@foreign-views/react</code></GuideLink> or <GuideLink id="api-packages-solid--runApp"><code>@foreign-views/solid</code></GuideLink>. Those packages also supply Fast Refresh helpers and <code>nativeComponent</code> for wrapping native modules.</p>
      <p>Using plain TypeScript? Import constructors like <code>NSButton</code> directly from <GuideLink id="api-packages-appkit"><code>@foreign-views/appkit</code></GuideLink> and <GuideLink id="counter-appkit">update a label by reference</GuideLink>.</p>

      <h2 id="shared-core">What the renderers share</h2>
      <p><GuideLink id="api-packages-core"><code>@foreign-views/core</code></GuideLink> tracks mounted views by ID in a <GuideLink id="api-packages-core--HostTree">host tree</GuideLink>. Each commit compares affected properties and child ranges with their last accepted values. Replacing a JavaScript handler alone sends zero bytes.</p>
      <p>AppKit and SwiftUI handle layout, focus, accessibility and drawing for their own controls. JSX describes native views without a DOM. For a label driven by an external source such as a level meter, give a <GuideLink id="text-bindings">direct binding</GuideLink> sole control of its value. Keep changes to the view hierarchy in JSX.</p>

      <h2 id="ffi">Connect Bun to Swift</h2>
      <p>A foreign function interface (FFI) lets TypeScript call functions in a native library. <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/native.ts">The Bun adapter</a> uses <code>bun:ffi</code> to load <code>libForeignViewsNative.dylib</code>, check the protocol version and register a callback.</p>
      <p>The host receives window settings once as JSON. The initial view tree and later changes travel in binary packets. A native module can include a small JSON configuration and a separate binary buffer within that packet. Embedded WebKit pages have a separate string message channel.</p>

      <h2 id="packets">Measure a label update</h2>
      <p>The writer sends an eight-byte header with the schema fingerprint and command count, followed by operations to create nodes, patch properties, splice children or invoke native commands. The reader validates bounds, strings, numbers, and ownership before applying a packet.</p>
      <p>Bun lends Swift the buffer for the duration of <code>ui_apply</code>. Swift copies values that must outlive that call. Packets are limited to 64 MiB and 500,000 commands.</p>
      <p>In each standalone counter, a press changes one string property. The header, command, property tag and length take 19 bytes together. The remaining bytes depend on what the label stores.</p>
      <ul>
        <li>The <GuideLink id="counter-react">React</GuideLink> and <GuideLink id="counter-solid">Solid</GuideLink> counters send one digit for a total of <strong>20 bytes</strong>. At 10, the packet grows to 21 bytes.</li>
        <li>The <GuideLink id="counter-appkit">AppKit counter</GuideLink> keeps text, font size and weight together in <code>nativeConfig</code>. Its first update is <strong>57 bytes</strong>. At 10, the packet grows to 58 bytes.</li>
      </ul>
      <p>Use the <GuideLink id="inspector">Inspector</GuideLink> to see which nodes change in your own app. The <GuideLink id="performance">performance guide</GuideLink> shows how to measure update size and timing.</p>
      <p><code>bun run check docs</code> verifies all ten presses in each window. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/architecture.md#a-button-press-in-bytes">packet breakdown</a>.</p>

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

      <h2 id="event-loop">Where the code runs</h2>
      <p><GuideLink id="api-packages-core--launch"><code>launch</code></GuideLink> gives the main thread to <code>NSApplication.run()</code>. AppKit schedules layout and display, including SwiftUI animations. In the default run loop mode it yields to the launcher every 500 ms to check signals and worker exits.</p>
      <p>A Bun worker runs application code, timers and file watchers. As soon as native input arrives, a byte on a private socket wakes the worker. Event data stays in memory and the worker drains it in batches. The worker can update the UI while the main thread is inside AppKit’s loop.</p>
      <p>Heavy JavaScript can delay state updates while native drawing continues. A synchronous commit still requires main-thread work. Opening a window directly on the main thread without the launcher uses a compatibility loop that shares time with Bun.</p>
      <p>For a <GuideLink id="shipping-runtime">standalone JavaScriptCore build</GuideLink>, the Swift runtime is linked into the executable and JavaScript runs on a private serial queue. If Swift already owns the window, <GuideLink id="embedded">embed a panel</GuideLink>. Each panel gets its own JavaScriptCore context and native view tree. Both hosts validate the same packets as the Bun host.</p>

      <h2 id="extend">Add a native view</h2>
      <p>To combine existing AppKit, SwiftUI, Metal or web content, <GuideLink id="hybrid">mix native views</GuideLink>. Use a <GuideLink id="native-modules">native module</GuideLink> for an app-owned API.</p>
      <p>For a new built-in primitive, add its shared types and kind in <code>packages/core/src/components.ts</code> and its fields in <code>packages/core/src/schema.ts</code>. Export its React and Solid components from the toolkit that owns the view. Run <code>bun tools/cli/schema.ts</code>, add the Swift rendering and events, run <code>bun run check</code>, then restart the development runner.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/react/src/reconciler.ts">React renderer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/solid/src/renderer.ts">Solid renderer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/src/wire.ts">Writer</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/Packet.swift">Reader</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/Renderer.swift">SwiftUI renderer</a></p>
    </article>
  );
}
