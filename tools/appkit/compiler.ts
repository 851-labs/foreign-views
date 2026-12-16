import { createHash } from "node:crypto";
import { join } from "node:path";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { checkProbes, compiler, extract, target, usingSDK } from "../sdk/compiler";
import { controls, declaration, type Control, type Selection } from "./properties";

export async function scan(name?: string, emit?: Selection) {
  return usingSDK(async (dir,sdk,version) => {
    await extract(dir,sdk,"AppKit");
    const all = controls(await Bun.file(join(dir,"AppKit.symbols.json")).json());
    if (!all.some(c => c.name === "NSSlider" && c.fields.length)) throw Error("Missing NSControl information");
    const entries = name ? all.filter(c => c.name.toLowerCase() === name.toLowerCase()) : all;
    if (!entries.length) throw Error("No public AppKit control named " + name + " in this index");
    const check = await compiler(dir,sdk);
    const code = new Map<string,string>();
    const lookup = new Map<string,{entry:Control; key:string}>();
    for (const entry of entries) for (const {name:key} of entry.fields) {
      const id = createHash("sha256").update(entry.name + "." + key).digest("hex").slice(0,12);
      try {
        const module = parseModule(declaration(entry,{props:[key]}));
        code.set(id,generateSwift(module));
        lookup.set(id,{entry,key});
      } catch {
        entry.skipped[key] = "Outside the manifest grammar";
      }
    }
    const rejected = await checkProbes(check,code);
    for (const [id,reason] of rejected) {
      const {entry,key} = lookup.get(id)!;
      entry.skipped[key] = reason;
    }
    for (const entry of entries) entry.fields = entry.fields.filter(f => !Object.hasOwn(entry.skipped,f.name));
    let module;
    if (emit) {
      if (!name) throw Error("Choose a control to emit");
      module = declaration(entries[0],emit);
      const result = await check(generateSwift(parseModule(module)));
      if (result.status !== 0) throw Error("Could not compile selected module\n" + result.diagnostics.slice(0,1500));
    }
    return {
      sdk:version, target, types:entries.length, supported:entries.filter(c => c.fields.length).length,
      setters:entries.reduce((s,c) => s+c.fields.length,0),controls:entries,module,
    };
  });
}
