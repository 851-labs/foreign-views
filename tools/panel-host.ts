import { $ } from "bun";
import { readdir } from "node:fs/promises";
import { basename, join, parse, resolve } from "node:path";
import { compilePanel } from "./embed";
import { buildWindowHost, nativeOmissions, type NativeOmission } from "./modules";
import { targets } from "./targets";

/** Each panel builds from the same virtual bootstrap filename. Intersect
 * omissions instead of overwriting equal output names in a merged graph.
 * One missing or unrecognized graph keeps the entire SDK. */
export function panelOmissions(graphs: readonly (Bun.BuildMetafile | undefined)[]): NativeOmission[] {
  const [first, ...rest] = graphs.map(nativeOmissions);
  return first?.filter(flag => rest.every(flags => flags.includes(flag))) ?? [];
}

export async function buildPanelHost(dir: string, inputs: readonly string[], preview: boolean, allNative: boolean) {
  const scripts = new Map<string, string>();
  const graphs = [];
  for (const input of inputs) {
    const output = parse(input).name + ".js";
    if (scripts.has(output)) throw Error("Duplicate panel resource " + output);
    const { script, metafile } = await compilePanel(resolve(dir, "panels", input));
    scripts.set(output, script);
    graphs.push(metafile);
  }
  if (preview) {
    const name = targets[basename(dir) as keyof typeof targets];
    await $`swift build --package-path ${dir} -c debug --product ${name}`;
    return { product: resolve(dir, ".build/debug", name), scripts };
  }

  // Keep SwiftPM's public manifests intact. The generated release package
  // applies Swift settings only to ForeignViewsNative, as for standalone apps.
  const sources = new Map<string, string>();
  const path = join(dir, "Sources");
  for (const file of (await readdir(path)).sort()) {
    if (file.endsWith(".swift")) sources.set(file, await Bun.file(join(path, file)).text());
  }
  const omissions = allNative ? [] : panelOmissions(graphs);
  if (omissions.length) console.log("Omitting unused native features", omissions.map(f => f.slice(8)).join(", "));
  const product = await buildWindowHost(dir, sources, false, omissions);
  return { product, scripts };
}
