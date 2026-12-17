import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { features, nativeOmissions } from "../cli/release/native-features";

async function retained(source: string) {
  const entry = resolve(import.meta.dir, "virtual-lazy.ts");
  const result = await Bun.build({
    entrypoints: [entry], files: { [entry]: source },
    minify: true, target: "bun", metafile: true,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  expect(result.success).toBeTrue();
  const omitted = new Set(nativeOmissions(result.metafile));
  return [...features.keys()].filter(flag => !omitted.has(flag)).map(flag => flag.slice(8)).sort();
}

test("lazy module initializers do not retain unused AppKit registrations", async () => {
  expect(await retained(`import { NSWindow } from "@foreign-views/appkit";
    console.log(NSWindow, (await import("@foreign-views/swiftui")).Slider)`)).toEqual(["SLIDER"]);
  expect(await retained(`import { Text } from "@foreign-views/swiftui";
    console.log(Text, (await import("@foreign-views/appkit")).NSButton)`)).toEqual(["APPKIT_BUTTON", "TEXT"]);

  // A runtime property lookup can use any exported control or window declaration.
  const all = [...features.keys()].map(flag => flag.slice(8))
    .filter(flag => flag.startsWith("APPKIT_") || flag === "SUMMARY_LIST" || flag === "NAVIGATION");
  expect(await retained(`console.log((await import("@foreign-views/appkit"))[process.argv[2]])`)).toEqual(all.sort());
});

test("lazy JSX imports retain only the selected native features in each renderer", async () => {
  for (const renderer of ["react", "solid"]) {
    for (const [toolkit, name, expected] of [
      ["appkit", "Sidebar", ["NAVIGATION", "TEXT"]],
      ["metal", "MetalView", ["METAL", "TEXT"]],
      ["swiftui", "Text", ["TEXT"]],
      ["swiftui", "List", ["LIST", "TEXT"]],
      ["swiftui", "WebView", ["TEXT", "WEB"]],
    ] as const) {
      const path = `@foreign-views/${toolkit}/${renderer}`;
      const source = `import { createRoot } from "@foreign-views/${renderer}";
        console.log(createRoot, (await import("${path}")).${name})`;
      expect(await retained(source), path + "." + name).toEqual([...expected]);
    }
  }
});

test("table data helpers can be used without retaining a native table or list", async () => {
  for (const name of ["packRows", "packRowEdits", "describeColumns", "packSummaryRows", "packSummaryMarks", "PagedRows"]) {
    expect(await retained(`import { ${name} } from "@foreign-views/appkit"; console.log(${name})`), name).toEqual([]);
    expect(await retained(`console.log((await import("@foreign-views/appkit")).${name})`), name).toEqual([]);
  }
});
