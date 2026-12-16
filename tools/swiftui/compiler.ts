import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { candidates, manifest, skip, type Entry, type Form } from "./signatures";
import { checkProbes, compiler, extract, target, usingSDK } from "../sdk/compiler";

async function graphs(dir: string, sdk: string) {
  for (const name of ["SwiftUI","SwiftUICore"] as const) await extract(dir,sdk,name);
  const paths = (await readdir(dir)).filter(n => /^SwiftUI(?:Core)?(?:@SwiftUI(?:Core)?)?\.symbols\.json$/.test(n)).sort();
  const index = candidates(await Promise.all(paths.map(path => Bun.file(resolve(dir,path)).json())));
  if (!index.some(e => e.name === "Toggle" && e.initializers)) throw Error("Missing SwiftUI view information in the installed SDK");
  return index;
}

export function combine(forms: Form[]) {
  return { module:"SystemControls", views:forms.map(f => f.declaration) };
}

export async function verify(entries: Entry[], dir: string, sdk: string, emit: boolean) {
  const forms = entries.flatMap(entry => entry.forms);
  if (!forms.length) return;
  const check = await compiler(dir,sdk);
  const probes = new Map(forms.map(f => [f.id,generateSwift(parseModule(manifest(f)))]));
  const rejected = await checkProbes(check,probes);
  for (const entry of entries) {
    entry.forms = entry.forms.filter(form => {
      const error = rejected.get(form.id);
      if (error) skip(entry,error);
      return !error;
    });
  }
  // An emitted module can include several controls. Compile that exact source
  // again without the diagnostic namespaces before sending it to stdout.
  if (emit && entries.every(entry => entry.forms.length)) {
    const module = parseModule(combine(entries.map(e => e.forms[0])));
    const output = await check(generateSwift(module));
    if (output.status !== 0) throw Error("Combined module failed\n" + output.diagnostics.slice(0,1400));
  }
}

export interface Selection { names?: string[]; form?: string; emit?: boolean }
export async function scan({ names = [], form, emit = false }: Selection = {}) {
  return usingSDK(async (dir,sdk,version) => {
    const all = await graphs(dir,sdk);
    const entries = names.length ? names.map(name => {
      const entry = all.find(e => e.name.toLowerCase() === name.toLowerCase());
      if (!entry) throw Error("No public SwiftUI view named " + name + " in this index");
      return entry;
    }) : all;
    if (form) {
      const entry = entries[0];
      entry.forms = entry.forms.filter(item => item.id === form);
      if (!entry.forms.length) throw Error("Unknown form for " + entry.name + ". List its current forms first.");
    }
    await verify(entries,dir,sdk,emit);
    return {
      sdk: version, target, types: entries.length,
      initializers: entries.reduce((n,e) => n + e.initializers,0),
      supported: entries.filter(e => e.forms.length).length,
      calls: entries.reduce((n,e)=>n+e.forms.length,0),
      views: entries,
    };
  });
}
