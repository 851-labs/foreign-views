import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compilePanel } from "../cli/embed";
import { panelOmissions } from "../cli/release/panel-host";

test("Swatchbook keeps every panel's features, even with identical bootstrap output names", async () => {
  const graphs = [];
  for (const input of ["AppKit.ts", "React.tsx", "Solid.tsx"]) {
    const { script, metafile } = await compilePanel("apps/swatchbook/src/panels/" + input);
    expect(script).toContain("__foreignPanel");
    expect(metafile).toBeDefined();
    const omitted = panelOmissions([metafile]);
    expect(omitted).not.toContain("FV_OMIT_APPKIT_BUTTON");
    expect(omitted).not.toContain("FV_OMIT_APPKIT_LABEL");
    expect(omitted).not.toContain("FV_OMIT_SLIDER");
    expect(omitted).toContain("FV_OMIT_METAL");
    graphs.push(metafile);
  }
  const omissions = panelOmissions(graphs);
  expect(omissions).toContain("FV_OMIT_NAVIGATION");
  expect(omissions).toContain("FV_OMIT_SUMMARY_LIST");
  expect(omissions).toContain("FV_OMIT_METAL");
  expect(panelOmissions([...graphs, undefined])).toEqual([]);
  expect(panelOmissions([{ inputs: {}, outputs: {} }, ...graphs])).toEqual([]);
  expect(panelOmissions([])).toEqual([]);

  const dir = await mkdtemp(join(tmpdir(), "foreign views panels "));
  try {
    async function panel(name: string) {
      const path = join(dir, name + ".ts");
      const sdk = JSON.stringify(require.resolve("@foreign-views/appkit"));
      await Bun.write(path, `import { ${name} } from ${sdk}; console.log(${name})`);
      return (await compilePanel(path)).metafile;
    }
    const sidebar = await panel("Sidebar"), list = await panel("summaryList");
    const mixed = panelOmissions([sidebar, ...graphs, list]);
    expect(mixed).not.toContain("FV_OMIT_NAVIGATION");
    expect(mixed).not.toContain("FV_OMIT_SUMMARY_LIST");
    expect(panelOmissions([...graphs, sidebar])).toContain("FV_OMIT_SUMMARY_LIST");
    expect(panelOmissions([list, ...graphs])).toContain("FV_OMIT_NAVIGATION");
    expect(panelOmissions([list, ...graphs, sidebar])).toEqual(mixed);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
