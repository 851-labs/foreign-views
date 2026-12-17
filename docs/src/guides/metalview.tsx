import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function MetalView() {
  return (
    <article id="metalview">
      <h1>Metal graphics</h1>
      <p>Drive an animated gradient from a native slider. React sends the value to <GuideLink id="api-components-metal-view">MetalView</GuideLink> when it changes. Metal draws the frames on its own clock.</p>

      <h2 id="fragment">Control a shader with a slider</h2>
      <p>On a Mac with Metal support, save <code>Wash.tsx</code> in the <GuideLink id="setup">SDK checkout root</GuideLink>. The <GuideLink id="api-packages-metal-react--MetalView">React component</GuideLink> passes the slider’s phase as the first <GuideLink id="api-components-metal-view--uniforms">uniform</GuideLink>. The shader reads it from <code>f.params[0]</code> and adds it to the elapsed time to set the blue channel.</p>
      <Snippet file="Wash.tsx">{`import { useState } from "react";
import { MetalView } from "@foreign-views/metal/react";
import { Button, Slider, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Wash", width: 520, height: 380,
};

const shader = \`
fragment float4 fvFragment(FVVertex v [[stage_in]],
                           constant FVFrame &f [[buffer(0)]]) {
  float blue = 0.5 + 0.5 * sin(f.time + f.params[0]);
  return float4(v.uv, blue, 1.0);
}
\`;

export default function Wash() {
  const [phase, setPhase] = useState(0);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState("");
  return (
    <VStack spacing={16} bottom={16}>
      <MetalView shader={shader} uniforms={[phase]} fill grow
        accessible="Animated color gradient" paused={paused}
        onError={setError} />
      {error && <Text selectable>{error}</Text>}
      <Slider label="Phase" value={phase} max={2 * Math.PI}
        onChange={setPhase} insetX={20} />
      <Button label={paused ? "Play" : "Pause"} shortcut="space"
        onPress={() => setPaused(value => !value)} />
    </VStack>
  );
}`}</Snippet>
      <p>Run the file from the same directory. Press Space to freeze the gradient. Move <strong>Phase</strong> to change blue while the clock stays fixed. Press Space again to resume.</p>
      <Snippet>{`bun run dev Wash.tsx`}</Snippet>
      <p>The host supplies a full-screen triangle. The shader receives normalized UV coordinates with the origin at the top left. The host draws into a BGRA8Unorm target. Keep the labeled slider and playback button outside the canvas so keyboard and VoiceOver users can reach them independently.</p>

      <h2 id="bindings">Pass data to the shader</h2>
      <dl>
        <dt>FVFrame</dt><dd>Buffer 0 holds <code>size</code> in pixels, <code>time</code> and <code>delta</code> in seconds, normalized <code>pointer</code>, <code>frame</code>, uniform <code>count</code>, and the first 16 values in <code>params</code> with zero padding.</dd>
        <dt>uniforms</dt><dd>Pass a number array or <code>Float32Array</code>. Fragment buffer 1 holds all values. Read within the uniform count.</dd>
        <dt>texture</dt><dd>Fragment texture 0 accepts an object with <code>width</code>, <code>height</code>, and <code>pixels</code>. Supply a <code>Uint8Array</code> with one byte per pixel. Sample the normalized red channel.</dd>
        <dt>particles</dt><dd>Use a <code>Float32Array</code> with four values per point at vertex buffer 1. Define <code>fvPointVertex</code> and <code>fvPointFragment</code> for an alpha-blended point pass.</dd>
      </dl>
      <p>Keep unchanged arrays stable. Replace them when their contents change. Look at <a href="https://github.com/851-labs/foreign-views/blob/main/apps/relay/src/orbit.metal">Relay’s shader</a> for an example with a land texture and orbiting points.</p>

      <h2 id="animation">Pause playback and handle errors</h2>
      <p>Try renaming <code>fvFragment</code> in Wash and save. The old gradient can stay visible while <GuideLink id="api-components-metal-view--onError"><code>onError</code></GuideLink> reports the missing function. Restore the name and save again. A successful compile clears the diagnostic.</p>
      <dl>
        <dt>paused, speed, fps</dt><dd>Pause continuous drawing, scale elapsed time, or request a frame rate. The default request is 60 FPS. The host clamps requests between 1 and 120. Changing <code>reset</code> resets the clock.</dd>
        <dt>onDrag(point)</dt><dd>Read normalized <code>x</code>, <code>y</code> and relative <code>dx</code>, <code>dy</code>. The initial press has zero deltas.</dd>
        <dt>onDragEnd(point)</dt><dd>Read the final normalized <code>x</code> and <code>y</code> once when the mouse button is released.</dd>
        <dt>onStats(fps, elapsedSeconds)</dt><dd>Receive draw submissions per second and simulation time. Actual presentation depends on the display and system load.</dd>
        <dt>onError(message)</dt><dd>Receive shader diagnostics. A successful compile clears the error with an empty string. A failed compile leaves the last good pipeline active.</dd>
      </dl>

      <h2 id="metal-input">Handle a drag inside the view</h2>
      <p>Read <code>f.pointer</code> directly in the shader. It starts at the center, follows presses and drags, and stays within the normalized view bounds. <GuideLink id="lumen">Lumen</GuideLink> uses this path to move the artwork. Without <code>onDrag</code> or <code>onDragEnd</code>, pointer updates stay in the native view.</p>
      <p>Use <code>orbitOffset</code> to control two consecutive yaw and pitch uniforms in radians. For example, <GuideLink id="relay">Relay</GuideLink> uses <code>{`orbitOffset={5}`}</code> and reads <code>f.params[5]</code> and <code>f.params[6]</code>. Supply both floats and choose a starting index from 0 through 14. The native view updates its frame parameters and leaves the full uniform buffer unchanged.</p>
      <p>Change <code>interactionReset</code> to recenter the pointer and restore the supplied camera angles. Change <code>reset</code> to restart the clock too. While paused, input and parameter changes redraw the image with zero delta and preserve the frame index. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/metal.md">Metal guide</a>.</p>

      <h2 id="metal-scope">Rotate a paused knot in Scope</h2>
      <p>Close Wash and run <code>bun run dev scope</code> from the checkout to open <GuideLink id="scope">Scope</GuideLink>. Press Space, drag the knot, then release. The view rotates while paused. On release the status changes to <strong>View rotated</strong>. Press <kbd>⌘ 0</kbd> to center it.</p>
      <p>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/App.ts">Scope</a>, <GuideLink id="api-packages-metal--MetalView"><code>new MetalView</code></GuideLink> from <code>@foreign-views/metal</code> receives the <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/model.ts">strand buffer</a> once. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/src/knot.metal">shader</a> reads yaw and pitch from slots 5 and 6. Only <code>onDragEnd</code> is subscribed. Width and palette changes replace the small uniform array and preserve the live camera.</p>
      <p>For artwork like <GuideLink id="web-lumen">Lumen</GuideLink>, the shader can use the pointer without any drag callback. Choose <code>onDrag</code> only when other UI needs intermediate coordinates. On unmount the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/MetalSurface.swift">native adapter</a> pauses drawing and disconnects its delegate and input handler.</p>

      <h2 id="export">Export a PNG</h2>
      <p>In JSX, increment a numeric <GuideLink id="api-components-metal-view--capture"><code>capture</code></GuideLink> token to open a save sheet for one frame. The first render never opens the sheet. <code>onCapture(filename)</code> reports the saved filename. In plain TypeScript, call <GuideLink id="api-packages-metal--MetalView--savePNG"><code>savePNG()</code></GuideLink> on the surface. The PNG contains the drawable at its current pixel size, without SwiftUI overlays.</p>

      <h2 id="metal-verification">Check the update path</h2>
      <p>From the checkout, the first command checks <a href="https://github.com/851-labs/foreign-views/blob/main/apps/scope/tests/App.test.ts">Scope’s 120 simulated drag moves</a> and <a href="https://github.com/851-labs/foreign-views/blob/main/apps/lumen/tests/App.test.tsx">Lumen’s paused edits</a> without a window. The last two commands prepare scene data in <code>.build/frames/</code> and render seven <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsNativeTests/SurfaceTests.swift">demo frames</a> offscreen with Metal.</p>
      <Snippet>{`bun test ./apps/scope/tests ./apps/lumen/tests
bun tools/check/scenes.ts
bun run --cwd packages/native test --filter demoFrames`}</Snippet>
      <p>If the image looks wrong but compilation succeeds, check the uniform count and buffer indices. Use the <GuideLink id="live-metrics">live window metrics</GuideLink> to separate JavaScript updates from native drawing.</p>
    </article>
  );
}
