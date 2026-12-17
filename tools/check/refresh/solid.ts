// Exercise the real Solid compiler, file watcher, native bridge and AppKit
// window. The fixture lives under .build so no developer files are touched.
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { verifyAssets } from "./assets";
import { checkWindow, type TestWindow } from "../window-check";

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/solid-refresh-"));
const entry = dir + "/App.tsx";
const child = dir + "/Counter.tsx";
const counter = (label: string, initialize = true, version = 1) => `
  import { createRenderEffect, createSignal, onMount } from "solid-js";
  import { createHotSignal } from "@foreign-views/solid";
  import { Text } from "@foreign-views/swiftui/solid";
  function Readout(props: { label: string; value: number; saved: number }) {
    createRenderEffect(() => console.log("visible", props.label, props.value, props.saved));
    return <Text>{props.label} {props.value} {props.saved}</Text>;
  }
  export function Counter() {
    console.log("counter mounted");
    const [count, setCount] = createSignal(0);
    const [saved, setSaved] = createHotSignal("counter", -1, ${version});
    onMount(() => {
      setCount(42);
      if (${initialize}) setSaved(17);
    });
    return <Readout label="${label}" value={count()} saved={saved()} />;
  }
`;
try {
  await Bun.write(entry, `
  import { Counter } from "./Counter";
  export const windowOptions = { title: "Solid Refresh Test", width: 310, height: 150 };
  export default function Demo() { return <Counter />; }
`);
  await Bun.write(child, counter("before"));
  await checkWindow([process.execPath, "tools/cli/dev.ts", "--solid", entry], { env: { NODE_ENV: "development" } }, verifyRefresh);
} finally {
  await rm(dir, { recursive: true, force: true });
}

async function verifyRefresh(app: TestWindow) {
  const { pid, commits, until } = app;
  await until(() => app.stdout.includes("visible before 42 17"), "initial signal update");
  await Bun.write(child, counter("edited"));
  await until(() => app.stdout.includes("visible edited 42 17"), "compatible template edit");
  const errorStart = app.stderr.length;
  await Bun.write(child, "export function Counter() { return <Text>unfinished");
  await until(() => app.stderr.slice(errorStart).includes("Counter.tsx"), "syntax error reporting");
  await Bun.write(child, counter("recovered"));
  await until(() => app.stdout.includes("visible recovered 42 17"), "recovery");
  assert.equal(app.stdout.match(/counter mounted/g)?.length, 1, "signal owner was remounted");
  assert(!app.stdout.includes("visible edited 0") && !app.stdout.includes("visible recovered 0"));
  await Bun.write(child, counter("logic", false));
  await until(() => app.stdout.includes("visible logic 42 17"), "keyed signal after owner replacement");
  await Bun.write(child, counter("version", false, 2));
  await until(() => app.stdout.includes("visible version 42 -1") && (app.stdout.match(/\[solid-refresh\]/g)?.length ?? 0) >= 5,
    "keyed signal version reset");
  assert.equal(app.stdout.match(/counter mounted/g)?.length, 3, "expected two owner replacements");
  const ids = [...app.stdout.matchAll(/pid (\d+)/g)].map(match => Number(match[1]));
  assert(ids.length >= 5 && ids.every(id => id === pid));
  assert(commits.length >= 5 && commits.every(commit => commit.nodes === 1 && commit.bytes > 0));
  console.log("Solid refresh passed · pid", pid, "· signals survived edits and recovery · keyed state obeyed its version ·",
    commits.map(commit => commit.bytes).join(", "), "bytes per commit");
  await verifyAssets(entry, "solid", app);
}
