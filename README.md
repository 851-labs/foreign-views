# Glasswave

A native Liquid Glass demo for macOS 26 or newer. The app runs a Bun executable with a local Swift package called `native`. There is no WebView, WebGPU, server, or dependency download.

Open **Glasswave.app** in Finder. To rebuild and launch from source, use the installed Bun and Xcode toolchain.

```sh
git clone https://github.com/pondorasti/glasswave.git
cd glasswave
bun run start
```

Use `bun run dev` for a debug build of the Swift library loaded by the local Bun runtime. Use `bun run build` to create the standalone, locally signed app without launching it. Close the old window before relaunching if you want only one copy.

## Try it

- Press + or − to call a JavaScript function from SwiftUI. Bun owns the count and returns its new value to Swift.
- Enter a name and press Return or the sparkles button for a greeting.
- Switch **Sunset backdrop** to blend between two animated mesh gradients. Move the slider to update the percentage. It leaves system audio unchanged.
- Watch the badge. A Bun timer sends the elapsed tick count to Swift every second. Closing the window ends the Bun process.

## Code map

1. `build.ts` compiles the local Swift package into `libGlassNative.dylib`, bundles `main.ts` with Bun's runtime, and signs the app.
2. `main.ts` uses `dlopen` and `JSCallback` from `bun:ffi`. It hands Swift a callback, runs a one-second timer, and requests bounded passes over queued AppKit events about every 8 ms. A synchronous call to `NSApp.run()` would block the JavaScript timer.
3. `native/Sources/GlassNative/Bridge.swift` exports four C-compatible functions, creates a native AppKit window, and hosts SwiftUI on the main thread. Closing detaches the view before Bun releases the callback.
4. `native/Sources/GlassNative/GlassView.swift` contains the controls, the animated mesh, and SwiftUI's native glass materials. The mesh moves independently of the one-second Bun timer.

The local package has no external dependencies. The built app contains its own Bun runtime, so it is larger than the source.
