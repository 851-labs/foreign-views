// Exercise both live JS workers, the local inspector and real Swift windows.
// The opt-in commands enter normal dispatch without simulating macOS input.
import { strict as assert } from "node:assert";
import { request } from "@foreign-views/core/inspect/client";
import { checkWindow } from "./window-check";

for (const [entry, renderer] of [["pulse", "react"], ["pulse-solid", "solid"]]) {
  let target = 0;
  const env = { FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
  await checkWindow([process.execPath, "tools/dev.ts", entry, "--inspect"], { env }, async ({ pid, commits, until }) => {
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
    assert.equal((await props(pad)).selected, true);
    await press(pad);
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
