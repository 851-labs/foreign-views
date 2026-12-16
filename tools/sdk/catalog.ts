import { join } from "node:path";

// Both browsers are portable HTML files. No network, external fonts, local
// dev server or package loader is needed after a scan.
export async function catalog(framework: "SwiftUI" | "AppKit", data: unknown) {
  const tool = framework.toLowerCase();
  const root = join(import.meta.dir, "..", tool);
  const [shell, body, build] = await Promise.all([
    Bun.file(join(import.meta.dir, "catalog.html")).text(),
    Bun.file(join(root, "catalog.html")).text(),
    Bun.build({entrypoints:[join(root, "catalog.js")],target:"browser",format:"iife",minify:true}),
  ]);
  if (!build.success || build.outputs.length !== 1) throw Error("Could not bundle the local catalog");
  const tokens: Record<string, string> = {
    EXTRA: framework === "AppKit" ? await Bun.file(join(root,"catalog.css")).text() : "",
    FRAMEWORK: framework, UPPER: framework.toUpperCase(), CLI: tool, BODY: body.trimEnd(),
    MEMBER: framework === "AppKit" ? "property" : "argument",
    DATA: JSON.stringify(data).replaceAll("<","\\u003c"),
    SCRIPT: (await build.outputs[0].text()).replace(/<\/script/gi, "<\\/script"),
  };
  return shell.replace(/__([A-Z]+)__/g, (_, key) => {
    if (!(key in tokens)) throw Error("Unknown catalog section " + key);
    return tokens[key];
  });
}
