import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { $ } from "bun";

export async function verifyEmbedded(exe: string, scratch: string) {
  const process = Bun.spawn([exe, "--check"], { cwd: scratch, stdout: "pipe", stderr: "inherit" });
  const deadline = setTimeout(() => process.kill("SIGKILL"), 45_000);
  try {
    const [status, log] = await Promise.all([process.exited, new Response(process.stdout).text()]);
    assert.equal(status, 0, "Embedded demo check failed. " + log);
    for (const adapter of ["TypeScript", "React", "Solid"]) {
      assert.ok(log.includes("Swatchbook " + adapter + " · two live editors · three native actions"), adapter);
    }
    const source = log.slice(log.indexOf("LinearGradient(")).trim();
    assert.match(source, /^LinearGradient\([\s\S]+endPoint: UnitPoint[^\n]+\n\)$/);
    const test = join(scratch, "SwatchbookExport.swift");
    await Bun.write(test, "import SwiftUI\nlet example: LinearGradient = " + source + "\n");
    await $`xcrun --sdk macosx swiftc -typecheck ${test}`;
  } finally { clearTimeout(deadline); }
}

if (import.meta.main) {
  const scratch = await mkdtemp(join(tmpdir(), "foreign views host "));
  const app = join(scratch, "Swatchbook.app");
  try {
    await $`ditto --norsrc --noextattr Swatchbook.app ${app}`;
    await $`codesign --verify --deep --strict ${app}`;
    await verifyEmbedded(join(app, "Contents/MacOS/Swatchbook"), scratch);
    console.log("Verified two Swift-hosted editors, nine actions, renderer changes, round trips and the SwiftUI export.");
  } finally { await rm(scratch, { recursive: true, force: true }); }
}
