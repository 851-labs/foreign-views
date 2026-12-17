import { tmpdir } from "node:os";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { nativeSources } from "../../packages/core/src/native-paths";

const root = resolve(import.meta.dir, "../..");
export const target = (process.arch === "x64" ? "x86_64" : "arm64") + "-apple-macosx26.0";
export const tool = async (args: string[], allowErrors = false) => {
  const child = Bun.spawn(["xcrun","--sdk","macosx",...args], {stdout:"pipe", stderr:"pipe"});
  const [status, output, diagnostics] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  if (status !== 0 && !allowErrors) throw Error(args[0] + " failed\n" + diagnostics.slice(0,1800));
  return { output:output.trim(), status, diagnostics };
};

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

export async function compiler(dir: string, sdk: string) {
  const args = ["swiftc","-swift-version","6","-parse-as-library","-sdk",sdk,"-target",target];
  const contract = resolve(root, nativeSources, "ForeignViewsModules");
  const swift = (await readdir(contract)).filter(n => n.endsWith(".swift")).sort().map(n => resolve(contract,n));
  await tool([...args,"-emit-module","-module-name","ForeignViewsModules","-package-name","ForeignViews",
    "-emit-module-path",resolve(dir,"ForeignViewsModules.swiftmodule"),...swift]);
  const file = resolve(dir,"Calls.swift");
  return async (code: string) => {
    await writeFile(file,code);
    return tool([...args,"-warnings-as-errors","-typecheck","-I",dir,file],true);
  };
}

export async function usingSDK<T>(read: (dir:string, sdk:string, version:string) => Promise<T>) {
  if (process.platform !== "darwin") throw Error("Discovery requires macOS and the macOS SDK");
  const dir = await mkdtemp(resolve(tmpdir(),"foreign-views-symbols-"));
  try {
    const sdk = (await tool(["--show-sdk-path"])).output;
    const version = (await tool(["--show-sdk-version"])).output;
    return await read(dir,sdk,version);
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}

export async function extract(dir: string, sdk: string, name: "SwiftUI" | "SwiftUICore" | "AppKit") {
  await tool(["swift-symbolgraph-extract","-module-name",name,"-target",target,"-sdk",sdk,
    "-active-platform-availability-only","-minimum-access-level","public","-skip-synthesized-members",
    "-skip-inherited-docs","-skip-protocol-implementations","-output-dir",dir]);
}

// Probe several calls in one compiler process. Do not hide toolchain failures
// as individual rejections. Require a clean pass even if every call failed.
export async function checkProbes(check: Awaited<ReturnType<typeof compiler>>, probes: Map<string,string>) {
  const rejected = new Map<string,string>();
  const imports = new Set<string>();
  const candidates = new Map<string,string>();
  for (const [id,source] of probes) {
    if (!/^[a-f0-9]{12}$/.test(id)) throw Error("Invalid compiler probe identifier");
    const code = source.replace(/^import .+$/gm, row => { imports.add(row); return ""; });
    candidates.set(id,'#sourceLocation(file: "Probe-' + id + '.swift", line: 1)\n' +
      "enum Probe" + id + " {\n" + code + "}\n#sourceLocation()\n");
  }
  while (true) {
    const result = await check([...imports,...candidates.values()].join("\n"));
    if (result.status === 0) return rejected;
    const before = candidates.size;
    for (const [id,reason] of rejectedCalls(result.diagnostics)) {
      if (candidates.delete(id)) rejected.set(id,reason);
    }
    if (before === candidates.size) throw Error("Could not verify declarations\n" + result.diagnostics.slice(0,1400));
  }
}
