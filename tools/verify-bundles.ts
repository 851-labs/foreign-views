// Stage exactly the files a ZIP recipient gets. Cloud-synced checkouts may
// attach com.apple.FinderInfo to .app folders as soon as they are created.
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { $ } from "bun";
import { request } from "@foreign-views/core/inspect/client";
import { targets } from "./targets";
import { verifyEmbedded } from "./verify-embedded";
import { checkWindow } from "./window-check";

const source = resolve(process.argv[2] ?? ".");
const scratch = await mkdtemp(resolve(tmpdir(), "foreign-views-test-"));
const license = await Bun.file(new URL("../LICENSE", import.meta.url)).text();
const sizes: number[][] = [];
try {
  for (const [id, name] of Object.entries(targets)) {
    const app = resolve(scratch, name + ".app");
    await $`ditto --norsrc --noextattr ${resolve(source, name + ".app")} ${app}`;
    await $`codesign --verify --strict --deep ${app}`;
    assert.equal(await Bun.file(resolve(app, "Contents/Resources/LICENSE")).text(), license, name + " license");
    const exe = resolve(app, "Contents/MacOS", name);
    if (id === "swatchbook") {
      await verifyEmbedded(exe, scratch);
      console.log(name, "· strict signature · two Swift-hosted panels per renderer");
      await rm(app, { recursive: true });
      continue;
    }
    const env = { FOREIGN_VIEWS_INSPECT: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
    await checkWindow([exe], { cwd: scratch, env }, async ({ pid, commits, until }) => {
      // Give the standalone runtime time to load its fonts, shaders and web content.
      if (id === "lumen" || id === "relay") {
        await until(() => commits.some((row, i) => i > 0 && row.nodes > 0), "live update");
      }
      if (id === "folio") {
        await until(() => commits.some(c => c.bytes > 30_000 && c.nodes >= 90), "Folio previews");
        assert(commits.every(c => c.bytes < 128 * 1024), "Document crossed the bridge");
      }
      await Bun.sleep(550);
      await assert.rejects(request(pid, { cmd: "info" }), /No private inspector|No running Foreign Views/);
      const { nodes, bytes } = commits[0];
      if (id === "pulse" || id === "pulse-solid") sizes.push([nodes, bytes]);
      console.log(name, "· strict signature ·", nodes, "nodes ·", bytes, "bytes · inspector off");
    });
    await rm(app, { recursive: true });
  }
  assert.equal(sizes.length, 2);
  assert.deepEqual(sizes[0], sizes[1]);
  console.log("All standalone apps launched, unmounted and exited cleanly.");
} finally {
  await rm(scratch, { force: true, recursive: true });
}
