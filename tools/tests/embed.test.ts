import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writePanel } from "../embed";

test("a panel import cannot pull in the Bun host or overwrite an earlier build on failure", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fv-embed-"));
  const path = join(dir, "Panel.ts"), output = join(dir, "Panel.js");
  try {
    const sample = "packages/core/tests/fixtures/embedded/AppKit.ts";
    await writePanel(sample, output);
    const source = await Bun.file(output).text();
    expect(source).toContain("__foreignPanel");
    expect(source).not.toContain("bun:ffi");
    expect(source).not.toContain("ui_open");
    for (const spec of ["bun:ffi","node:fs","fs","bun"]) {
      await Bun.write(path, 'import * as m from ' + JSON.stringify(spec) + '; console.log(m);');
      await expect(writePanel(path,output)).rejects.toThrow(/JavaScriptCore/);
      expect(await Bun.file(output).text()).toBe(source);
    }
    await expect(writePanel(output, output)).rejects.toThrow("separate");
    await expect(writePanel(sample, path)).rejects.toThrow("separate");
  } finally { await rm(dir,{ recursive: true }); }
});
