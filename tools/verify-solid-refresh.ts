// Exercise the real Solid compiler, file watcher, native bridge and AppKit
// window. The fixture lives under .build so no developer files are touched.
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/solid-refresh-"));
const entry = dir + "/App.tsx";
const child = dir + "/Counter.tsx";
const counter = (label: string) => `
  import { createRenderEffect, createSignal, onMount } from "solid-js";
  import { Text } from "@glasswave/solid";
  function Readout(props: { label: string; value: number }) {
    createRenderEffect(() => console.log("visible", props.label, props.value));
    return <Text>{props.label} {props.value}</Text>;
  }
  export function Counter() {
    console.log("counter mounted");
    const [count, setCount] = createSignal(0);
    onMount(() => setCount(42));
    return <Readout label="${label}" value={count()} />;
  }
`;
await Bun.write(entry, `
  import { Counter } from "./Counter";
  export const windowOptions = { title: "Solid Refresh Test", width: 310, height: 150 };
  export default function Demo() { return <Counter />; }
`);
await Bun.write(child, counter("before"));

const proc = Bun.spawn([process.execPath, "tools/dev.ts", "--solid", entry], {
  stdout: "pipe", stderr: "pipe",
  env: { ...process.env, NODE_ENV: "development", GLASSWAVE_TRACE: "1" },
});
let stdout = "", stderr = "";
async function collect(stream: ReadableStream<Uint8Array>, write: (text: string) => void) {
  const decoder = new TextDecoder();
  for await (const chunk of stream) write(decoder.decode(chunk, { stream: true }));
}
const streams = [collect(proc.stdout, text => stdout += text), collect(proc.stderr, text => stderr += text)];

async function until(check: () => boolean, label: string) {
  const end = Date.now() + 12_000;
  while (!check()) {
    if (Date.now() > end || proc.exitCode !== null) {
      throw Error("Failed " + label + "\n" + stdout.slice(-1800) + "\n" + stderr.slice(-1800));
    }
    await Bun.sleep(30);
  }
}

try {
  await until(() => stdout.includes("visible before 42"), "initial signal update");
  await Bun.write(child, counter("edited"));
  await until(() => stdout.includes("visible edited 42"), "compatible template edit");
  const errorStart = stderr.length;
  await Bun.write(child, "export function Counter() { return <Text>unfinished");
  await until(() => stderr.slice(errorStart).includes("Counter.tsx"), "syntax error reporting");
  await Bun.write(child, counter("recovered"));
  await until(() => stdout.includes("visible recovered 42") && stdout.match(/\[solid-refresh\]/g)?.length === 3,
    "recovery");
  assert.equal(stdout.match(/counter mounted/g)?.length, 1, "signal owner was remounted");
  assert(!stdout.includes("visible edited 0") && !stdout.includes("visible recovered 0"));
  const ids = [...stdout.matchAll(/pid (\d+)/g)].map(match => Number(match[1]));
  assert(ids.length >= 3 && ids.every(id => id === proc.pid));
  const commits = [...stdout.matchAll(/commit (\{[^\n]+\})/g)].map(match => JSON.parse(match[1]));
  assert(commits.length >= 3 && commits.every(commit => commit.nodes === 1 && commit.bytes > 0));
  console.log("Solid refresh passed · pid", proc.pid, "· signal 42 survived edits, error and recovery ·",
    commits.map(commit => commit.bytes).join(", "), "bytes per commit");
} finally {
  proc.kill("SIGTERM");
  const timeout = setTimeout(() => proc.kill("SIGKILL"), 3000);
  await proc.exited;
  clearTimeout(timeout);
  await Promise.all(streams);
  await rm(dir, { recursive: true, force: true });
}
