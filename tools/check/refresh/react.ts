// End-to-end check. Exercise the real watcher, React, the C ABI and an AppKit
// window. Leave the developer's source files alone, including on failure.
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { verifyAssets } from "./assets";
import { checkWindow, type TestWindow } from "../window-check";
import { strict as assert } from "node:assert";

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/refresh-"));
const entry = dir + "/App.tsx";
const child = dir + "/Readout.tsx";
const component = (label: string) => `
import { useState, useEffect } from "react";
import { Text } from "@foreign-views/swiftui/react";
export function Readout() {
  const [count, setCount] = useState(0);
  useEffect(() => { if (count === 0) setCount(42); }, []);
  useEffect(() => { console.log("visible", "${label}", count) }, [count]);
  return <Text>${label} {count}</Text>;
}
`;
try {
  await Bun.write(entry, `
import { Readout } from "./Readout";
export const windowOptions = { title: "Foreign Views Refresh Test", width: 310, height: 150 };
export default function Demo() { return <Readout />; }
`);
  await Bun.write(child, component("before"));
  await checkWindow([process.execPath, "tools/cli/dev.ts", entry], {}, verifyRefresh);
} finally {
  await rm(dir, { recursive: true, force: true });
}

async function verifyRefresh(app: TestWindow) {
  const { pid, commits, until } = app;
  await until(() => app.stdout.includes("visible before 42"), "initial effects");
  await Bun.write(child, component("edited"));
  await until(() => app.stdout.includes("visible edited 42"), "compatible edit");
  const errorStart = app.stderr.length;
  await Bun.write(child, "export function Readout() { return <Text>unfinished");
  // Bun may surface the failed transform as a bundle error without a filename.
  await until(() => /Bundle failed|Readout\.tsx/.test(app.stderr.slice(errorStart)), "syntax error reporting");
  await Bun.write(child, component("recovered"));
  await until(() => app.stdout.includes("visible recovered 42"), "recovery");
  assert(!app.stdout.includes("visible edited 0") && !app.stdout.includes("visible recovered 0"));
  const ids = [...app.stdout.matchAll(/pid (\d+)/g)].map(m => Number(m[1]));
  assert(ids.length >= 3 && ids.every(id => id === pid));
  assert(commits.length >= 4 && commits[0].commands === 2);
  assert(commits.slice(1).every(c => c.commands === 1 && c.nodes === 1 && c.properties === 1));
  console.log("Live refresh passed · pid", pid, "· state 42 survived edits, error and recovery ·",
    commits.map(c => c.bytes).join(", "), "bytes per commit");

  // Changing hook order normally remounts this component. An explicit,
  // versioned state slot opts the draft into development restoration.
  const draft = (phase: string, version: number, extra: boolean) => `
    import { useState, useEffect } from "react";
    import { useHotState } from "@foreign-views/react";
    import { Text } from "@foreign-views/swiftui/react";
    export function Readout() {
      ${extra ? "useState(1);" : ""}
      const [value, set] = useHotState("draft", "empty", ${version});
      useEffect(() => {
        console.log("draft", "${phase}", value);
        if ("${phase}" === "seed") set("saved");
      }, [value]);
      return <Text>{value}</Text>;
    }
  `;
  await Bun.write(child, draft("seed", 1, false));
  await until(() => app.stdout.includes("draft seed saved"), "keyed initialization");
  await Bun.write(child, draft("remount", 1, true));
  await until(() => app.stdout.includes("draft remount saved"), "keyed state after a hook change");
  await Bun.write(child, draft("newVersion", 2, true));
  await until(() => app.stdout.includes("draft newVersion empty"), "keyed state reset");
  console.log("Keyed React state survived a remount and reset with its version");

  // Use the same real window for a hybrid edit. A shader compile failure
  // should leave the old pipeline running and the document loaded exactly once.
  const shader = (red: number) => `
    fragment float4 fvFragment(FVVertex v [[stage_in]],constant FVFrame &f [[buffer(0)]]) {
      return float4(${red}, v.uv, 1.0);
    }`;
  const page = (label:string) => `<script>
    function send(s) { window.webkit.messageHandlers.foreignViews.postMessage(s) }
    window.addEventListener('foreignViews', e => send('${label}:' + e.detail))
    send('boot ${label}')
  </script>`;
  const program = dir + "/test.metal";
  const html = dir + "/test.html";
  await Bun.write(program, shader(0.2));
  await Bun.write(html, page("alpha"));
  await Bun.write(child, `
    import { useState } from "react";
    import { MetalView } from "@foreign-views/metal/react";
    import { HStack, WebView } from "@foreign-views/swiftui/react";
    import shader from "./test.metal" with { type: "text" };
    import html from "./test.html" with { type: "text" };
    export function Readout() {
      const [payload, setPayload] = useState("hello");
      return <HStack>
        <MetalView width={150} height={90} shader={shader}
          onError={message => console.log(message ? "shader-invalid" : "shader-ok")}
          onStats={(fps, time) => console.log("frame", time)} />
        <WebView width={150} height={90} html={html} interactive payload={payload}
          onMessage={message => {
            console.log("web",message);
            if (message === "alpha:hello") setPayload("🌊 'quoted' $1");
          }} />
      </HStack>;
    }
  `);
  await until(() => app.stdout.includes("web alpha:🌊 'quoted' $1") && app.stdout.includes("shader-ok"), "web round trip");
  await Bun.write(program, "THIS_IS_NOT_A_SHADER");
  await until(() => app.stdout.includes("shader-invalid"), "Metal compiler error");
  await until(() => app.stdout.slice(app.stdout.indexOf("shader-invalid")).includes("frame "), "last working pipeline");
  await Bun.write(program, shader(0.82));
  await until(() => app.stdout.slice(app.stdout.indexOf("shader-invalid")).includes("shader-ok"), "shader recovery");
  assert.equal(app.stdout.split("web boot alpha").length,2, "unrelated edits reloaded WebKit");
  await Bun.write(html, page("beta"));
  await until(() => app.stdout.includes("web beta:🌊 'quoted' $1"), "web content refresh");
  console.log("Hybrid refresh passed · same window, bidirectional WebKit, shader fallback and recovery");
  await verifyAssets(entry, "react", app);
}
