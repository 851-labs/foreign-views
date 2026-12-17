import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleWindow, compileWindow, writePanel } from "../cli/embed";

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

test("standalone scripts replace the Bun launcher and flag common unbound globals", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fv-window-"));
  const path = join(dir, "main.ts");
  try {
    for (const source of [
      "import {join} from 'node:path'; console.log(join('a','b'))",
      "console.log(Bun.file('input'))", "console.log(Buffer.from('abc'))",
      "console.log(process.env.HOME)", "fetch('https://example.invalid')",
    ]) {
      await Bun.write(path, source);
      await expect(bundleWindow(path)).rejects.toThrow("JavaScriptCore does not provide");
    }
    await Bun.write(path, `const Bun = {file: () => 'Bun.file and Buffer.from'}; console.log(Bun.file())`);
    expect(await bundleWindow(path)).toContain("Bun.file and Buffer.from");
    for (const app of ["scope","pulse","pulse-solid"]) {
      const { script: text, metafile } = await compileWindow("apps/" + app + "/src/main.ts");
      if (app === "pulse-solid") {
        // main.ts imports the renderer. Its TSX should compile without an explicit --solid.
        expect(Object.keys(metafile!.inputs).some(path => path.includes("/react/"))).toBeFalse();
      }
      expect(text).toContain("__foreignPanel");
      expect(text).toContain("__foreignHost");
      expect(text).not.toContain("bun:ffi");
      expect(text).not.toContain("ui_open");
    }
  } finally { await rm(dir, { recursive:true }); }
});
