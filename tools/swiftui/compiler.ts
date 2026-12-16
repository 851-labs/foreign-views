import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { candidates, manifest, skip, type Entry, type Form } from "./signatures";

const root = resolve(import.meta.dir, "../..");
const target = (process.arch === "x64" ? "x86_64" : "arm64") + "-apple-macosx26.0";
const tool = async (args: string[], allowErrors = false) => {
  const child = Bun.spawn(["xcrun","--sdk","macosx",...args], {stdout:"pipe", stderr:"pipe"});
  const [status, output, diagnostics] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  if (status !== 0 && !allowErrors) throw Error(args[0] + " failed\n" + diagnostics.slice(0,1800));
  return { output:output.trim(), status, diagnostics };
};

async function graphs(dir: string, sdk: string) {
  for (const name of ["SwiftUI","SwiftUICore"]) {
    await tool(["swift-symbolgraph-extract","-module-name",name,"-target",target,"-sdk",sdk,
      "-active-platform-availability-only","-minimum-access-level","public","-skip-synthesized-members",
      "-skip-inherited-docs","-skip-protocol-implementations","-output-dir",dir]);
  }
  const paths = (await readdir(dir)).filter(n => /^SwiftUI(?:Core)?(?:@SwiftUI(?:Core)?)?\.symbols\.json$/.test(n)).sort();
  const index = candidates(await Promise.all(paths.map(path => Bun.file(resolve(dir,path)).json())));
  if (!index.some(e => e.name === "Toggle" && e.initializers)) throw Error("Missing SwiftUI view information in the installed SDK");
  return index;
}

function generated(form: Form) {
  // Each call gets its own scope and diagnostic filename. Resolve all calls
  // together, drop rejected forms and require a clean pass for the remainder.
  const source = generateSwift(parseModule(manifest(form))).replace(/^import .+$/gm, "");
  return '#sourceLocation(file: "Probe-' + form.id + '.swift", line: 1)\n' +
    "enum Probe" + form.id + " {\n" + source + "}\n#sourceLocation()\n";
}

export function rejectedCalls(diagnostics: string) {
  const failures = new Map<string, string>();
  for (const [,id,detail] of diagnostics.matchAll(/^Probe-([a-f0-9]{12})\.swift:\d+:\d+: error: (.*)$/gm)) {
    if (failures.has(id)) continue;
    const reason = /only available|unavailable|deprecated/.test(detail) ? "Swift availability or deprecation" :
      /inferred|generic|constraint/.test(detail) ? "Swift generic constraints" : "Swift type checking";
    failures.set(id,reason);
  }
  return failures;
}

async function compiler(dir: string, sdk: string) {
  const args = ["swiftc","-swift-version","6","-parse-as-library","-sdk",sdk,"-target",target];
  const contract = resolve(root,"native/Sources/ForeignViewsModules");
  const swift = (await readdir(contract)).filter(n => n.endsWith(".swift")).sort().map(n => resolve(contract,n));
  await tool([...args,"-emit-module","-module-name","ForeignViewsModules","-package-name","ForeignViews",
    "-emit-module-path",resolve(dir,"ForeignViewsModules.swiftmodule"),...swift]);
  const file = resolve(dir,"Calls.swift");
  return async (code: string) => {
    await writeFile(file,code);
    return tool([...args,"-warnings-as-errors","-typecheck","-I",dir,file],true);
  };
}

export function combine(forms: Form[]) {
  return { module:"SystemControls", views:forms.map(f => f.declaration) };
}

export async function verify(entries: Entry[], dir: string, sdk: string, emit: boolean) {
  let pending = entries.flatMap(entry => entry.forms);
  if (!pending.length) return;
  const check = await compiler(dir,sdk);
  // If every candidate failed, compile an empty probe too. A missing module
  // or broken toolchain should never look like an empty set of controls.
  while (true) {
    const result = await check("import SwiftUI\nimport ForeignViewsModules\n" + pending.map(generated).join("\n"));
    if (result.status === 0) break;
    const rejected = rejectedCalls(result.diagnostics);
    const before = pending.length;
    for (const entry of entries) {
      entry.forms = entry.forms.filter(form => {
        const error = rejected.get(form.id);
        if (error) skip(entry,error);
        return !error;
      });
    }
    pending = entries.flatMap(entry => entry.forms);
    if (pending.length >= before) throw Error("Could not verify SwiftUI declarations\n" + result.diagnostics.slice(0,1400));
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
  if (process.platform !== "darwin") throw Error("SwiftUI discovery requires macOS and the macOS SDK");
  const dir = await mkdtemp(resolve(tmpdir(),"foreign-views-symbols-"));
  try {
    const sdk = (await tool(["--show-sdk-path"])).output;
    const version = (await tool(["--show-sdk-version"])).output;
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
  } finally {
    await rm(dir, {recursive:true, force:true});
  }
}
