// Exercise both live JS workers, the local inspector and real Swift windows.
// The opt-in commands enter normal dispatch without simulating macOS input.
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { request } from "@foreign-views/core/inspect/client";
import { checkWindow } from "../window-check";

for (const [entry, renderer] of [["pulse", "react"], ["pulse-solid", "solid"]]) {
  let target = 0;
  const env = { FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
  await checkWindow([process.execPath, "tools/cli/dev.ts", entry, "--inspect-sources"], { env }, async ({ pid, commits, until }) => {
    target = pid;
    async function control(name: string) {
      const { nodes } = await request(pid, { cmd: "tree", search: name });
      const found = nodes.find(node => node.label === name);
      assert(found, "Missing control " + name);
      return found.id;
    }
    const props = async (id: number) => (await request(pid, { cmd: "node", id })).props;
    const press = (id: number) => request(pid, { cmd: "press", id });
    const initial = await request(pid, { cmd: "info" });
    assert.equal(initial.pid, pid);
    assert.equal(initial.renderer, renderer);
    assert.equal(initial.nodes, commits[0].nodes);
    assert.equal(initial.commits, 1);
    const pad = await control("Coral step 1");
    const tempo = await control("Tempo");
    const probe = async () => request(pid, { cmd: "node", id: pad });
    let padInfo = await probe();
    for (let i = 0; !padInfo.bounds && i < 80; i++) {
      await Bun.sleep(25);
      padInfo = await probe();
    }
    const { source, bounds } = padInfo;
    assert(source && bounds, "Expected a source and bounds " + JSON.stringify(padInfo));
    assert.equal(source.file, "apps/" + entry + "/src/App.tsx");
    const line = (await Bun.file(source.file).text()).split("\n")[source.line - 1];
    assert(line.slice(source.column - 1).startsWith("<Action"), "Origin should point at the JSX tag");
    assert(bounds.width > 10 && bounds.height > 10);
    const hit = await request(pid, { cmd: "hit", x: bounds.x + bounds.width/2, y: bounds.y + bounds.height/2 });
    assert.equal(hit.id, pad, "Pick the same pad by its window coordinates");
    assert.deepEqual(hit.source, source);
    const point = [bounds.x + 10, bounds.y + 10].map(String);
    const cli = Bun.spawn([process.execPath, "tools/inspect.ts", "hit", ...point, "--pid", String(pid), "--json"]);
    assert.equal(JSON.parse(await new Response(cli.stdout).text()).id, pad);
    assert.equal(await cli.exited, 0);
    const page = await request(pid, { cmd: "tree", search: "@" + point.join(",") });
    assert.equal(page.nodes[0].id, pad);
    await assert.rejects(request(pid, { cmd: "hit", x: -1, y: -5 }), /No measured view/);
    console.log(renderer, source, bounds);
    assert.equal((await props(pad)).selected, true);
    await press(pad);
    const trace = await request(pid, { cmd: "explain" });
    assert.equal(trace.events[0].id, pad);
    assert.equal(trace.commits.length, 1);
    assert(trace.commits[0].changes.some(c => c.id === pad && c.keys.includes("selected")));
    assert.equal(trace.bytes, trace.commits[0].bytes);
    assert.equal(trace.commits[0].lifetime?.mounts, 0);
    assert.equal(trace.truncated, false);
    assert.equal((await props(pad)).selected, false);
    await request(pid, { cmd: "slider", id: tempo, value: 144 });
    assert.equal((await props(tempo)).value, 144);
    await assert.rejects(request(pid, { cmd: "slider", id: tempo, value: 200 }), /outside its range/);
    const edited = await request(pid, { cmd: "watch" });
    assert.deepEqual(edited.events.recent.map(event => [event.source, event.event]),
      [["inspector", "press"], ["inspector", "slider"]]);
    assert.equal(edited.info.commits, 3);
    await press(await control("Play"));
    await until(() => commits.length >= edited.info.commits + 3, "running playhead");
    await press(await control("Pause"));
    await press(await control("Reset"));
    assert.equal(await control("Coral step 1"), pad);
    assert.equal((await props(pad)).selected, true);
    assert.equal((await props(tempo)).value, 108);
    const before = await request(pid, { cmd: "watch" });
    await Bun.sleep(1100);
    const after = await request(pid, { cmd: "watch" });
    assert.equal(after.info.errors, 0);
    assert.equal(after.info.nodes, initial.nodes);
    assert.equal(after.info.commits, before.info.commits);
    assert.equal(after.frames.pumps, before.frames.pumps, "Unexpected idle native event drain");
    console.log(renderer, "·", initial.nodes, "nodes · toggled, changed tempo, played, paused and reset · no idle drains");
  });
  await assert.rejects(request(target, { cmd: "info" }), /No private inspector|No running Foreign Views/);
}

// Reordering two keyed views must differ from replacing a key at the same position.
await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/inspector-"));
try {
  const file = resolve(dir, "App.tsx");
  for (const renderer of ["react", "solid"]) {
    const react = renderer === "react";
    await writeFile(file, [
      react ? 'import { useState } from "react";' : 'import { createSignal, For } from "solid-js";',
      'import { signal } from "@foreign-views/core";',
      'import { Button, Text, VStack } from "@foreign-views/swiftui/' + renderer + '";',
      'export const windowOptions = { title: "Identity", width: 300, height: 200 };',
      'const locked = signal(false), opacity = locked.map(on => on ? 0.4 : 1);',
      'export default function Test() {',
      '  const [keys, set] = ' + (react ? "useState" : "createSignal") + '(["a","b"]);',
      '  return <VStack><Button label="Sort" onPress={() => set(["b","a"])} />',
      '    <Button label="Replace" onPress={() => set(["c","a"])} />',
      '    <Button label="Lock" bindProps={{ disabled: locked, selected: locked, opacity }} onPress={() => locked.set(true)}/>',
      react ? '    {keys.map(key => <Text key={key}>{key}</Text>)}' :
        '    <For each={keys()}>{key => <Text>{key}</Text>}</For>',
      '  </VStack>;',
      '}',
    ].join("\n"));
    const env = { FOREIGN_VIEWS_INSPECT_ACTIONS: "1", FOREIGN_VIEWS_INSPECT_SOURCES: "0" };
    await checkWindow([process.execPath, "tools/cli/dev.ts", file, "--inspect"], { env },
      async ({ pid }) => {
        assert.equal((await request(pid, { cmd: "info" })).renderer, renderer);
        const { nodes } = await request(pid, { cmd: "tree", kind: "button" });
        const detail = await request(pid, { cmd: "node", id: nodes[0].id });
        assert(!detail.source && !detail.label);
        const ids = async () => (await request(pid, { cmd: "tree", kind: "text" })).nodes.map(n => n.id);
        const [a,b] = await ids();
        await request(pid, { cmd: "press", id: nodes[0].id });
        const first = await request(pid, { cmd: "explain" });
        assert.deepEqual(await ids(), [b,a]);
        assert.deepEqual(first.commits[0].lifetime, { mounts: 0, unmounts: 0, replaced: [] });
        await request(pid, { cmd: "press", id: nodes[1].id });
        const [c, same] = await ids();
        assert.equal(same, a);
        assert.notEqual(c, b);
        const trace = await request(pid, { cmd: "explain" });
        assert.deepEqual(trace.commits[0].lifetime, { mounts: 1, unmounts: 1, replaced: [{ old: b, next: c, parent: nodes[0].parent }] });
        console.log(renderer, "· sort retained both rows · replacement", b, "→", c, "·", trace.bytes, "bytes");
        const id = nodes[2].id;
        await request(pid, { cmd: "press", id });
        const bound = await request(pid, { cmd: "explain" });
        assert.equal(bound.commits.length, 1);
        assert.deepEqual(bound.commits[0].changes, [{ id, op: "patch", keys: ["disabled", "selected", "opacity"] }]);
        assert.equal(bound.bytes, 27);
        await assert.rejects(request(pid, { cmd: "press", id }), /disabled/);
        console.log(renderer, "· lock bound 3 fields in", bound.bytes, "bytes · second press rejected");
      });
  }
} finally { await rm(dir, { recursive: true, force: true }); }
