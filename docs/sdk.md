# Glasswave SDK guide

The public entry is [sdk/index.ts](../sdk/index.ts). [Component types](../sdk/components.ts) are the reference for optional props. Import React hooks from `react` and host components from `glasswave`. Use a normal `.tsx` file.

## Native controls

| Component | Purpose |
| --- | --- |
| `VStack`, `HStack`, `ZStack` | Vertical, horizontal and layered layout. Use `spacing`, `align` and `alignY`. |
| `Spacer`, `Divider` | Flexible space and separators. Use `vertical` for a vertical rule. |
| `Text`, `Symbol` | A native label or SF Symbol. Labels accept strings and numbers. Use `digits` for monospaced digits and `numeric` for number animation. |
| `Button` | Text or icon button with `onPress`. Supply a descriptive `label` for icon-only actions. Supports plain, borderless, glass and prominent styles. |
| `Action` | A native plain button with a custom horizontal stack of children. Supply `label` and `onPress`. |
| `TextField` | Controlled text with `value`, `onChange` and optional `onSubmit`. |
| `Toggle`, `Slider` | Controlled switch or slider with an accessible label. Slider values must be finite and within the range, which defaults to 0 through 1. |
| `LinearGradient`, `MeshGradient` | A strip of colors or an animated mesh. See [Glasswave](../apps/glasswave/App.tsx) for sinusoidal control points. |
| `ScrollView` | A native scroll area with a lazy vertical stack by default. Use `lazy={false}` to lay out every child. |
| `List` | Fixed-height keyed rows with viewport windowing and overscan. |

Layout uses points. `fill` and `grow` request all available width and height. Set padding with `insetX` or `leading` and `trailing`, plus `top` and `bottom`. Colors are RGB numbers such as `0x60e0f9`. Use `glass="capsule"` or a numeric corner radius for Liquid Glass. Common modifiers include `color`, `background`, `radius`, `border`, `opacity`, `disabled`, `help` and `accessible`.

### Large lists

```tsx
<List data={satellites} keyOf={s => s.id} rowHeight={39} fill grow>
  {s => <Action label={s.name} fill onPress={() => select(s.id)}>
    <Text>{s.name}</Text>
    <Spacer />
    <Text digits>{s.altitude} km</Text>
  </Action>}
</List>
```

Return one native root per item. The fixed height includes any desired gap. SwiftUI reports the visible page and React renders a slice with extra rows on both sides. Rows that leave the slice unmount. Store durable state by ID in a parent or external store. With `windowed={false}` the entire React and native model tree stays mounted. SwiftUI still draws a page of rows. [Relay](../apps/relay/Catalog.tsx) uses this mode for its Burst stress test.

## Interactive web islands

`WebView` hosts one local `WKWebView` inside SwiftUI. Static markup is the default. For trusted scripts, explicitly set `interactive`. A string `payload` arrives as the detail of a `glasswave` event. Send a string back using the page’s message handler.

```tsx
const page = `
  <button id="inc">Increment</button>
  <script>
    const button = document.getElementById("inc")
    window.addEventListener("glasswave", e => button.textContent = e.detail)
    button.onclick = () => window.webkit.messageHandlers.glasswave.postMessage("increment")
  </script>
`;

function HybridCounter() {
  const [count, set] = useState(0);
  return <WebView html={page} height={70} interactive
    payload={"Count " + count}
    onMessage={value => { if (value === "increment") set(n => n+1); }} />;
}
```

Use stable HTML and send state in `payload`. The bridge passes it as a WebKit argument, with no interpolation into source. The current document receives the latest value when it becomes ready. The coordinator uses nonpersistent storage, limits navigation to the local document, applies a restrictive content policy, and accepts main-frame strings up to 65,536 UTF-8 bytes. Treat page messages as input and validate them in TypeScript. Give the component trusted markup only. See [the web adapter](../native/Sources/GlassNative/LocalWebView.swift) and [Lumen’s curve editor](../apps/lumen/curve.html).

## Metal surfaces

```tsx
const shader = `
fragment float4 gwFragment(GWVertex v [[stage_in]],
                           constant GWFrame &f [[buffer(0)]]) {
    return float4(v.uv, .5 + .5*sin(f.time + f.params[0]), 1.);
}
`;

<MetalView shader={shader} uniforms={[phase]} paused={paused} fill grow
  onError={message => setError(message)}
  onStats={(fps, time) => console.log(fps, time)} />
```

The host supplies a full-screen triangle and compiles the fragment function with the [Metal prelude](../native/Sources/GlassNative/MetalSurface.swift). The drawable is BGRA8Unorm. Inside the shader, UV coordinates start at the top left.

| Resource | Binding |
| --- | --- |
| `GWFrame` | Fragment buffer 0 and optional point vertex buffer 0. Includes drawable size in pixels, elapsed seconds, delta, normalized pointer, frame number, uniform count and the first 16 uniform values. |
| `uniforms` | The complete Float32 array at fragment buffer 1. Read within `f.count`. The first 16 values are also copied into `f.params`, zero-padded. |
| `texture` | Optional fragment texture 0 with `width`, `height` and `pixels`. Supply one unsigned byte per pixel. Sample as normalized red. |
| `particles` | Optional point vertex buffer 1. Four Float32 values per point. Provide both `gwPointVertex` and `gwPointFragment` for an alpha-blended point pass after the background. |

Treat array props as immutable and keep unchanged buffers stable. The native side replaces each resource separately and retains the previous pipeline on a shader compile error. The selected orbit, globe and 10,000 GPU points in [Relay’s shader](../apps/relay/orbit.metal) use these bindings.

- `fps` requests a draw rate. Actual submissions depend on the display, system load and visibility. `onStats` reports draw submissions per second and elapsed simulation time.
- `paused` switches to redraws on demand. `speed` scales elapsed time. Change the `reset` token to restart the animation clock.
- `onDrag` receives normalized `x` and `y` plus relative `dx` and `dy`. The initial press has zero delta.
- Increment `capture` to export one frame through a macOS save sheet. `onCapture` reports the saved filename. The initial render never opens a panel. `onError` receives shader diagnostics, or an empty string after a successful compile.

## Custom host components

Compose existing controls entirely in TSX. To add a new SwiftUI primitive, define its typed tag in `sdk/components.ts`, update `sdk/schema.ts`, regenerate with `bun tools/schema.ts`, and extend the Swift renderer and event handling. Validate incoming data where needed. Run `bun run check` and restart the development runner.
