import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function MetalView() {
  return (
    <article id="metalview">
      <h1>MetalView</h1>
      <p>Render a Metal fragment shader inside the native view tree. The host supplies the vertex stage, animation clock, and pointer input. Your component supplies shader source and data.</p>
      <h2 id="fragment">Draw a fragment</h2>
      <p>Save <code>Wash.tsx</code> in the repository root and run <code>bun run dev Wash.tsx</code>. Move the slider to shift the blue channel of the animated gradient.</p>
      <Snippet file="Wash.tsx">{`import { useState } from "react";
import { MetalView, Slider, VStack } from "@foreign-views/react";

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
  return (
    <VStack spacing={16} bottom={16}>
      <MetalView shader={shader} uniforms={[phase]} fill grow />
      <Slider label="Phase" value={phase} max={2 * Math.PI}
        onChange={setPhase} insetX={20} />
    </VStack>
  );
}`}</Snippet>
      <p>The shader receives normalized UV coordinates with the origin at the top left. The host draws a full-screen triangle into a BGRA8Unorm target.</p>
      <h2 id="bindings">Shader bindings</h2>
      <dl>
        <dt>FVFrame</dt><dd>Buffer 0 holds <code>size</code> in pixels, <code>time</code> and <code>delta</code> in seconds, normalized <code>pointer</code>, <code>frame</code>, uniform <code>count</code>, and the first 16 values in <code>params</code> with zero padding.</dd>
        <dt>uniforms</dt><dd>Pass a number array or <code>Float32Array</code>. Fragment buffer 1 holds all values. Read within the uniform count.</dd>
        <dt>texture</dt><dd>Fragment texture 0 accepts an object with <code>width</code>, <code>height</code>, and <code>pixels</code>. Supply a <code>Uint8Array</code> with one byte per pixel. Sample the normalized red channel.</dd>
        <dt>particles</dt><dd>Use a <code>Float32Array</code> with four values per point at vertex buffer 1. Define <code>fvPointVertex</code> and <code>fvPointFragment</code> for an alpha-blended point pass.</dd>
      </dl>
      <p>Keep unchanged arrays stable. Replace them when their contents change. Look at <a href="https://github.com/851-labs/foreign-views/blob/main/apps/relay/orbit.metal">Relay’s shader</a> for an example with a land texture and orbiting points.</p>
      <h2 id="animation">Playback &amp; events</h2>
      <dl>
        <dt>paused, speed, fps</dt><dd>Pause continuous drawing, scale elapsed time, or request a frame rate. The default request is 60 FPS. The host clamps requests between 1 and 120. Changing <code>reset</code> resets the clock.</dd>
        <dt>onDrag(point)</dt><dd>Read normalized <code>x</code>, <code>y</code> and relative <code>dx</code>, <code>dy</code>. The initial press has zero deltas.</dd>
        <dt>onDragEnd(point)</dt><dd>Read the final normalized <code>x</code> and <code>y</code> once when the mouse button is released.</dd>
        <dt>onStats(fps, elapsedSeconds)</dt><dd>Receive draw submissions per second and simulation time. Actual presentation depends on the display and system load.</dd>
        <dt>onError(message)</dt><dd>Receive shader diagnostics. A successful compile clears the error with an empty string. A failed compile leaves the last good pipeline active.</dd>
      </dl>
      <h2 id="metal-input">Native pointer input</h2>
      <p>Read <code>f.pointer</code> directly in the shader. It starts at the center, follows presses and drags, and stays within the normalized view bounds. <GuideLink id="lumen">Lumen</GuideLink> uses this path to move the artwork. Without <code>onDrag</code> or <code>onDragEnd</code>, pointer updates stay in the native view.</p>
      <p>Use <code>orbitOffset</code> to control two consecutive yaw and pitch uniforms in radians. For example, <GuideLink id="relay">Relay</GuideLink> uses <code>{`orbitOffset={5}`}</code> and reads <code>f.params[5]</code> and <code>f.params[6]</code>. Supply both floats and choose a starting index from 0 through 14. The native view updates its frame parameters and leaves the full uniform buffer unchanged.</p>
      <p>Change <code>interactionReset</code> to recenter the pointer and restore the supplied camera angles. Change <code>reset</code> to restart the clock too. While paused, input and parameter changes redraw the image with zero delta and preserve the frame index. See the <a href="https://github.com/851-labs/foreign-views/blob/main/docs/metal.md">Metal guide</a>.</p>
      <h2 id="export">Export a PNG</h2>
      <p>Increment a numeric <code>capture</code> token to open a save sheet for one frame. The first render never opens the sheet. <code>onCapture(filename)</code> reports the saved filename. The PNG contains the drawable at its current pixel size, without SwiftUI overlays.</p>
    </article>
  );
}
