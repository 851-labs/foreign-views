import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { compileWindow } from "../embed";
import { nativeOmissions, packageSource } from "../modules";

const navigation = "FV_OMIT_NAVIGATION";
const list = "FV_OMIT_SUMMARY_LIST";

async function bundle(source: string) {
  const entry = resolve(import.meta.dir, "virtual-main.ts");
  const result = await Bun.build({
    entrypoints: [entry], files: { [entry]: source },
    minify: true, target: "bun", metafile: true,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  expect(result.success).toBe(true);
  return result.metafile!;
}

test("release graphs distinguish unused barrel exports from actual navigation imports", async () => {
  for (const renderer of ["react", "solid", "appkit"]) {
    const name = renderer === "appkit" ? "NSTextField" : "Text";
    const prefix = 'import { ' + name + ' as Field, Sidebar as Folders } from "@foreign-views/' + renderer + '";';
    expect(nativeOmissions(await bundle(prefix + 'console.log(Field)'))).toEqual([navigation, list]);
    expect(nativeOmissions(await bundle(prefix + 'console.log(Folders)'))).toEqual([list]);
  }
});

test("a summary list can ship on its own, or alongside navigation", async () => {
  const prefix = 'import { SummaryListView, SplitView, summaryList } from "@foreign-views/appkit";';
  for (const api of ["SummaryListView", "summaryList"]) {
    expect(nativeOmissions(await bundle(prefix + 'console.log(' + api + ')'))).toEqual([navigation]);
  }
  expect(nativeOmissions(await bundle(prefix + 'console.log(SplitView, summaryList)'))).toEqual([]);
});

test("JavaScriptCore uses the actual production graph for React and Solid", async () => {
  for (const name of ["pulse", "pulse-solid", "mail"]) {
    const { metafile } = await compileWindow("apps/" + name + "/main.ts", name === "pulse-solid");
    expect(metafile).toBeDefined();
    expect(nativeOmissions(metafile)).toEqual(name === "mail" ? [] : [navigation, list]);
  }
});

test("keep a complete host for unrecognized graphs and isolate flags from user targets", async () => {
  expect(nativeOmissions()).toEqual([]);
  expect(nativeOmissions(await bundle('console.log("no known SDK inputs")'))).toEqual([]);
  const unknown = await bundle("console.log(42)");
  const output = Object.values(unknown.outputs)[0];
  output.inputs["third-party/core/src/library.ts"] = { bytesInOutput: 18 };
  expect(nativeOmissions(unknown)).toEqual([]);
  const full = packageSource(["AppViews"]);
  const reduced = packageSource(["AppViews"], [], false, [navigation]);
  expect(full).not.toContain("FV_OMIT");
  expect(reduced.split("\n").filter(line => line.includes("FV_OMIT"))).toEqual([
    expect.stringContaining('.target(name: "ForeignViewsNative"'),
  ]);
  expect(reduced).toContain('.define("FV_OMIT_NAVIGATION")');
  expect(reduced).not.toContain(list);
});
