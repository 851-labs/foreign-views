import { $ } from "bun";
import { dlopen } from "bun:ffi";
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { cpus, tmpdir, totalmem } from "node:os";
import { basename, join, resolve } from "node:path";
import { buildSolid } from "@foreign-views/solid/compiler";
import { nativePackage } from "../../packages/core/src/native-paths";
import { stageHost, stageWindow } from "../../tools/cli/release/bundle";
import { buildWindowHost } from "../../tools/cli/modules";
import { bundleWindow } from "../../tools/cli/embed";

const shared = import.meta.dir;
const root = resolve(shared, "../..");
const clock = dlopen("/usr/lib/libSystem.B.dylib", { mach_absolute_time:{args:[],returns:"u64"} });
const flags = ["-O","-whole-module-optimization","-parse-as-library","-swift-version","6",
  "-target",(process.arch === "arm64" ? "arm64" : "x86_64") + "-apple-macos26.0"];
const observer = "libWindowProbe.dylib";

export interface WindowInfo {
  keyAt:number; tickMs:number; width:number; height:number; scale:number; maxHz:number;
}
export interface Usage { wallMs:number; processMs:number; processPercent:number }
export interface Build { executable:string; packageBytes:number; probeBytes:number; binaryHash:string; scriptHash?:string }
export type Programs = Record<string, "SwiftUI" | "AppKit" | { entry:string; solid?:boolean; jsc?:boolean }>;

async function bytes(dir:string): Promise<number> {
  let sum = 0;
  for (const item of await readdir(dir, {withFileTypes:true})) {
    const path = join(dir,item.name);
    if (item.isDirectory()) sum += await bytes(path);
    else if (item.isFile()) sum += (await stat(path)).size;
    else throw Error("Unexpected symbolic link or special file in benchmark bundle");
  }
  return sum;
}
const digest = async (path: string) =>
  createHash("sha256").update(await Bun.file(path).bytes()).digest("hex");

export async function environment(files: string[]) {
  const pm = (await $`pmset -g`.quiet()).text();
  const git = Bun.spawnSync(["git","-C",root,"rev-parse","--show-toplevel","HEAD"]);
  const [checkout, head] = git.stdout.toString().trim().split("\n");
  const sources = files.concat(["benchmarks/cli.ts","benchmarks/windows/build.ts","benchmarks/windows/observe.ts","benchmarks/windows/stats.ts",
    "benchmarks/windows/SwiftWindow.swift","benchmarks/windows/WindowProbe.swift","packages/core/src/native-paths.ts",
    "tools/cli/release/bundle.ts","bun.lock"]);
  return {
    revision:git.success && checkout === root ? head : undefined,
    fixtures:Object.fromEntries(await Promise.all(sources.map(async file=>[file,await digest(join(root,file))]))),
    arch:process.arch, cpu:cpus()[0].model, memoryGiB:totalmem()/2**30,
    powerMode:pm.match(/^\s*(?:low)?powermode\s+(\d+)/mi)?.[1] ?? "unknown",
    powerSource:(await $`pmset -g batt`.quiet()).text().match(/'([^']+)'/)?.[1] ?? "unknown",
    bun:Bun.version, react:require("react/package.json").version, solid:require("solid-js/package.json").version,
    macOS:(await $`sw_vers -productVersion`.quiet()).text().trim(),
    swift:(await $`xcrun --sdk macosx swift --version`.quiet()).text().split("\n")[0],
    sdk:(await $`xcrun --sdk macosx --show-sdk-version`.quiet()).text().trim(), swiftFlags:flags,
  };
}

// Identical observer, metadata template and icon for all local release apps.
// Keep the bundles in a fresh directory, away from the user's projects.
export async function withApps<P extends Programs>(project:string,programs:P,
    run:(built:Record<keyof P,Build>)=>Promise<void>, options: { files?:string[]; accessibility?:boolean } = {}) {
  const scratch = await mkdtemp(join(tmpdir(),"fv-windows-"));
  try {
    const swiftOptions = options.accessibility ? ["--scratch-path",join(root,".build","accessibility"),
      "-Xswiftc","-DFOREIGN_VIEWS_ACCESSIBILITY_TESTING"] : [];
    await $`swift build --package-path ${nativePackage} -c release ${swiftOptions}`.cwd(root).quiet();
    const release = (await $`swift build --package-path ${nativePackage} -c release ${swiftOptions} --show-bin-path`.cwd(root).quiet()).text().trim();
    const library = join(release,"libForeignViewsNative.dylib");
    const probe = join(scratch,observer);
    const sources = [join(shared,"WindowProbe.swift"),join(project,"Measure.swift"),...(options.files ?? []).map(s=>join(project,s))];
    await $`xcrun --sdk macosx swiftc ${flags} -emit-library -module-name WindowProbe ${sources} -o ${probe}`;
    await $`codesign -fs - ${probe}`.quiet();
    await $`swift tools/cli/release/Icons.swift waveform`.cwd(root).quiet();
    const icon = join(scratch,"AppIcon.icns");
    await $`iconutil -c icns .build/waveform.iconset -o ${icon}`.cwd(root).quiet();
    const built = {} as Record<keyof P,Build>;
    let jsHost: string | undefined;
    for (const [key,program] of Object.entries(programs)) {
      assert(/^[A-Za-z0-9]+$/.test(key));
      const name = "FV" + basename(project) + key;
      const app = join(scratch,name + ".app");
      const contents = join(app,"Contents");
      for (const dir of ["MacOS","Resources","Frameworks"]) await mkdir(join(contents,dir),{recursive:true});
      const executable = join(contents,"MacOS",name);
      const resource = (item:string) => join(contents,"Resources",item);
      await Bun.write(resource("LICENSE"),Bun.file(join(root,"LICENSE")));
      await Bun.write(resource("AppIcon.icns"),Bun.file(icon));
      const plist = (await Bun.file(join(root,"Info.plist")).text()).replaceAll("Foreign Views",name)
        .replace("local.foreign-views.demo","local.foreign-views.benchmark." + name);
      await Bun.write(join(contents,"Info.plist"),plist);
      await $`ditto --norsrc --noextattr ${probe} ${join(contents,"Frameworks",observer)}`.quiet();
      let scriptHash: string | undefined;
      if (typeof program === "string") {
        const files = [join(shared,"SwiftWindow.swift"),join(project,"Reference.swift")];
        const kind = program === "AppKit" ? ["-D","APPKIT"] : [];
        await $`xcrun --sdk macosx swiftc ${flags} -module-name WindowReference ${kind} ${files} -o ${executable}`;
      } else if (program.jsc) {
        jsHost ??= await buildWindowHost(project,new URL("./ObserverMain.swift",import.meta.url),options.accessibility);
        const script = await bundleWindow(join(project,program.entry),!!program.solid);
        await stageWindow(jsHost,executable,contents,script);
        scriptHash = await digest(resource("Main.js"));
      } else {
        const entry = join(scratch,name + ".ts");
        const imports = [join(shared,"observe.ts"),join(project,program.entry)];
        await Bun.write(entry,imports.map(file=>"import " + JSON.stringify(file) + ";").join("\n"));
        if (program.solid) await buildSolid(entry,executable);
        else await $`bun build --compile --production ${entry} --outfile ${executable}`.quiet();
        await stageHost(library,contents,false);
      }
      await $`codesign -fs - ${app}`.quiet();
      await $`codesign --verify --strict --deep ${app}`;
      built[key as keyof P] = {executable,packageBytes:await bytes(app),probeBytes:(await stat(probe)).size,
        binaryHash:await digest(executable),scriptHash};
    }
    await run(built);
  } finally {
    await rm(scratch,{recursive:true,force:true});
  }
}

export function launch<T extends {info:WindowInfo}>(app:Build,mode:string,timeout=15_000) {
  const env = {...process.env,NODE_ENV:"production",FV_BENCH_MODE:mode,
    FOREIGN_VIEWS_TRACE:"", FOREIGN_VIEWS_INSPECT:"0", FOREIGN_VIEWS_SNAPSHOT:""};
  const start = Number(clock.symbols.mach_absolute_time());
  const result = Bun.spawnSync([app.executable],{env,timeout,stderr:"pipe"});
  if (!result.success) {
    const stderr = result.stderr.toString();
    const detail = stderr.split("\n").find(line=>line.startsWith("Window benchmark failed."));
    if (!detail) console.error(stderr);
    throw Error(basename(app.executable) + " " + mode + " " + (detail ??
      "timed out or failed with status " + result.exitCode));
  }
  const trial = JSON.parse(result.stdout.toString().trim()) as T;
  const {keyAt,tickMs,scale,maxHz} = trial.info;
  assert(Number.isSafeInteger(start) && Number.isSafeInteger(keyAt) && keyAt > start && tickMs > 0);
  assert(scale > 0 && maxHz > 0);
  return {...trial,start,keyMs:(keyAt-start)*tickMs};
}
