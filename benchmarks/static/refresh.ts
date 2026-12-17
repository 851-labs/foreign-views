import { strict as assert } from "node:assert";
import { dirname, join } from "node:path";
import { request } from "@foreign-views/core/inspect/client";
import { checkWindow } from "../../tools/check/window-check";
import { compileStatic, withPulse } from "./compile";

// Exercise the normal development compilers with the original and the
// precompiled TSX. Only the disposable working copy ever changes.
await withPulse(async entries => {
  for (const p of entries) {
    const source = await Bun.file(p.baseline).text();
    const entry = join(dirname(p.baseline), "Test.tsx"), edited = join(dirname(p.baseline), "Edit.tsx");
    const replacement = source.replace("size={25}", "size={27}").replace("onPress={reset}", "onPress={() => setStep(11)}");
    assert(replacement.includes("size={27}") && replacement.includes("onPress={() => setStep(11)}"));
    await Bun.write(edited, replacement);
    for (const version of ["baseline", "optimized"] as const) {
      const next = version === "baseline" ? replacement : compileStatic(edited, p.model, p.renderer).code;
      const initial = await Bun.file(p[version]).text();
      await Bun.write(entry, initial);
      const env = { NODE_ENV: "development", FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
      await checkWindow([process.execPath, "tools/cli/dev.ts", entry, "--inspect"], { env }, async ({ pid, commits, until }) => {
        const control = async (label: string) => {
          const { nodes } = await request(pid, { cmd: "tree", search: label });
          const row = nodes.find(n => n.label === label);
          assert(row, "Missing " + label);
          return row.id;
        };
        const node = async (id: number) => (await request(pid, { cmd: "node", id })).props;
        const title = async () => (await request(pid, { cmd: "tree", kind: "text", limit: 1 })).nodes[0].id;
        const tap = async (label: string) => request(pid, { cmd: "press", id: await control(label) });
        const coral = await control("Coral step 1");
        assert.equal((await node(await title())).size, 25);
        await tap("Coral step 1");
        await tap("Jump to step 5");
        await request(pid, { cmd: "slider", id: await control("Tempo"), value: 121 });
        assert.equal((await node(coral)).selected, false);
        const refresh = async (code: string, size: number) => {
          const before = commits.length;
          await Bun.write(entry, code);
          await until(() => commits.length > before, "native edit " + p.renderer + " " + version);
          assert.equal((await node(await title())).size, size);
          assert.equal((await request(pid, { cmd: "info" })).errors, 0);
        };
        await refresh(next, 27);
        const heldState = (await node(await control("Tempo"))).value === 121 &&
          !(await node(await control("Coral step 1"))).selected &&
          (await node(await control("Jump to step 5"))).selected;
        const heldHandles = coral === await control("Coral step 1");
        await tap("Reset");
        assert.equal((await node(await control("Jump to step 12"))).selected, true, "Stale handler");
        await refresh(initial, 25);
        await tap("Reset");
        assert.equal((await node(await control("Coral step 1"))).selected, true);
        assert.equal((await node(await control("Jump to step 1"))).selected, true);
        console.log(p.renderer, version, "· pid", pid, "· static title and live handler refreshed both ways · state",
          heldState, "· handle", heldHandles);
        assert.equal(heldState, true, "Unexpected state loss");
      });
    }
  }
});
