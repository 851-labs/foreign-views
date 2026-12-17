# Inspect a running app

Foreign Views exposes the same mounted native elements, commit history and input diagnostics for plain TypeScript, React and Solid. Start a development window from the checkout.

```sh
FOREIGN_VIEWS_INSPECT=1 bun run dev pulse
```

Use `pulse-solid` to inspect the Solid implementation. The development launcher also accepts `bun run dev pulse --inspect`. The inspector stays off in standalone apps and with `NODE_ENV=production`.

In another terminal, open the native viewer.

```sh
bun run start inspector
```

Select a process in the top bar. Search for `slider` in the hierarchy and select a row. Drag that slider in the target app, then select its input event or a changed element to inspect its current properties. Pause freezes automatic refresh. Refresh takes a new sample. The viewer is read-only.

## Explain an update

Launch `bun run dev pulse --inspect-sources` or `bun run dev pulse-solid --inspect-sources`. Type `@150,170` in the viewer’s search box at the initial window size, or run `bun run inspect hit 150 170`. The first pad should show its bounds and the JSX tag in the app’s `App.tsx`. Click that pad in Pulse, then run `bun run inspect explain`. Look for a change to `selected`, the matching commit number in the events column and the total bytes in that input batch. The CLI accepts `--json` for scripting.

![A live Pulse slider, its JSX location and bounds, and the two properties updated by its latest event](media/inspector-trace-window.jpg)

Points start at the top left of the window’s content area. The picker searches the mounted layout in reverse paint order, preferring a button or action over its decorative content. It approximates rectangular bounds. Custom shapes and gestures can yield different results. Bounds may be unavailable before layout, for a lazy offscreen element or for a native implementation’s private children.

An input batch includes only the commits made during that dispatch. A later promise or timer has its own commit with no inferred cause. A batch can have zero bytes. The commit reports the number of mounts and unmounts and up to 32 pairs of old and new handles that occupied the same parent slot. A keyed reorder retains the handles. Replacing a key can replace a handle. `truncated` marks an input or its commits aging out of history.

## Terminal

```sh
bun run inspect list
bun run inspect watch
bun run inspect tree --kind slider
bun run inspect tree --search '#10'
bun run inspect node 10
bun run inspect hit 150 170
bun run inspect explain
bun run inspect explain 3 --json
bun run inspect bridge --limit 5
bun run inspect frames
bun run inspect events --json
```

Use IDs from the current tree in place of the example IDs. If several apps are available, add `--pid PID` from `list`. The interactive dashboard refreshes every half second. Space pauses and resumes it, and **q** exits. When piped or given `--json`, `watch` prints one snapshot. Every command accepts `--json`.

| Command | What to look for |
| --- | --- |
| `list` | PID, renderer, mounted count, commits, error count and enabled permissions. |
| `tree` | Elements in display order. Use `--kind button` for an exact native kind, or `--search NAME` for part of a kind, component name or enabled label. A number or `#ID` selects that ID. |
| `node ID` | Parent, child count, supported actions, hidden and disabled status, properties, bounds and optional source location. |
| `hit X Y` | The view at the given window point. Search `@X,Y` in the viewer to select it. |
| `explain [BATCH]` | The latest or specified input batch, its synchronous commits, changed properties, mounts, unmounts and byte count. |
| `bridge` | Accepted packet bytes, command and property counts, encode time and synchronous native apply time. Each commit lists the first 32 commands with element IDs and changed property names. A splice updates child order. |
| `frames` | Time spent collecting and dispatching JS event batches, plus a recent Metal FPS sample if available. |
| `events` | Element ID, event type, source and time for the entire dispatch batch. Multiple events can share a batch. Total dispatch time counts that batch once. |

Tree pages start with 100 matches. Use `--offset 100 --limit 100` for the next page. The root container has ID 0 and is omitted from the tree count. A virtualized list exposes its mounted rows. Remounting an element can change its ID.

History arrays are oldest first in JSON. Human-readable histories put the newest entry first. The process keeps up to 250 commits, 250 input events and 250 pump measurements in memory. Choose `--limit 1` through `--limit 250` for a shorter or longer sample. Elapsed timestamps start when the inspector starts. Totals span the session. The mean, p95 and maximum use the most recent 250 pump samples, even with a smaller display limit.

The JS event pump includes synchronous renders and commits inside dispatch. It excludes waiting for events, the native step, and display presentation. The Metal FPS reading comes from the latest mounted Metal view reporting `onStats` in the last three seconds. There is no estimate of overall display FPS. Disable inspection for benchmark runs.

## Exercise a demo

The app must opt in to synthetic input separately. `press` supports built-in AppKit buttons with `onPress`. With label access enabled their titles are searchable. App-owned native events and file pickers have no synthetic invocation. Use a demo with disposable data. Handlers can have the same side effects as a real control, including saving files. The text argument may be visible in shell history.

```sh
FOREIGN_VIEWS_INSPECT_LABELS=1 FOREIGN_VIEWS_INSPECT_ACTIONS=1 bun run dev pulse --inspect
```

From another terminal, look up the first Coral pad, the Mint track’s mute action, and the tempo slider.

```sh
bun run inspect tree --search "Coral step 1"
bun run inspect tree --search "Mute Mint"
bun run inspect tree --kind slider
```

In a fresh React run these were 62, 142, and 10. Substitute the IDs returned for your process. Use the exact label `Coral step 1` when search also matches steps 10 through 16.

```sh
bun run inspect press 62
bun run inspect press 142
bun run inspect slider 10 120
bun run inspect events --limit 3
bun run inspect bridge --limit 3
```

The active count should drop from 24 to 23, then to 15. The tempo should read 120 BPM. Use **Reset** to restore the initial pattern and tempo.

`press` works with buttons and actions. `text` replaces a field value and `submit` invokes its Return handler. Toggles take `on` or `off`. Sliders take a finite number in the configured range. Use `--` before a negative number. The app rejects stale IDs, hidden or disabled controls, mismatched actions and edits during a pending host update.

These commands dispatch through the renderer. A successful response confirms dispatch. Controlled components can normalize or reject a change. Check the window or the next commit for the result. Physical focus, hit testing, and keyboard behavior still require direct testing.

## Access and data

- The listener uses a Unix socket with mode `0600` under an owner-only directory in `/tmp`. Processes running as the same macOS user can connect. There is no TCP endpoint, arbitrary code evaluation or remote shell.
- By default, snapshots include structural data, numeric and boolean properties, and property names. Text, field values, messages, HTML, payloads, source strings, shaders and buffers are withheld. The event log records no input values or error messages. An `invoke` entry identifies the receiving node. It omits the command name and argument.
- `FOREIGN_VIEWS_INSPECT_LABELS=1` exposes short control labels and the window title. Labels can contain user data. `FOREIGN_VIEWS_INSPECT_ACTIONS=1` allows the five input commands. Both flags are read when the app opens.
- `--inspect-sources` enables inspection and allows relative file names and line and column numbers. Equivalently set both `FOREIGN_VIEWS_INSPECT=1` and `FOREIGN_VIEWS_INSPECT_SOURCES=1` in the development launcher. The compiler tags direct SDK JSX imports and locally declared `nativeComponent` calls. Files outside the checkout use their base name. Plain TypeScript, dynamic elements and forwarded components may have no location. This flag does not expose source contents, labels or actions.
- Closing the app stops the listener and removes the socket on normal shutdown. Discovery skips unreachable endpoints.

For a typed client, import `listInspectors` and `request` from `@foreign-views/core/inspect/client`. For example, print one bridge summary per active app.

```ts
import { listInspectors, request } from "@foreign-views/core/inspect/client";

for (const { pid, renderer } of await listInspectors()) {
  const { info, bridge } = await request(pid, { cmd: "watch", limit: 1 });
  console.log(pid, renderer, info.commits, bridge.recent.at(-1)?.changes);
}
```

Run `bun test ./packages/core/tests/inspect.test.ts ./packages/core/tests/inspect-renderers.test.ts` to check the socket, CLI, redaction, timing and controlled input on both renderers without opening a window. Run `bun run check inspector` to verify source coordinates, input traces and the difference between a reorder and a replacement in real windows.
