import { strict as assert } from "node:assert";
import { environment, launch, withApps } from "../windows/build";
import { order } from "../windows/stats";
import { packetSequence, summarize, validate, type Host, type Result, type Trial } from "./results";
import { requireDisplay } from "../../tools/verification";

requireDisplay("The Pulse window benchmark");

const jsc = process.argv.includes("--jsc");
const programs = {
  SwiftUI:"SwiftUI", React:{entry:"react.ts"}, Solid:{entry:"solid.ts",solid:true},
  ...(jsc && {
    JSCReact:{entry:"jsc-react.ts",jsc:true}, JSCSolid:{entry:"jsc-solid.ts",solid:true,jsc:true},
  }),
} as const;
const variants = Object.keys(programs) as Host[];
const env = await environment([
  ...["run.ts","results.ts","record.ts","react.ts","solid.ts","Commit.swift","Frames.swift","Measure.swift",
    "Reference.swift"].map(f=>"benchmarks/pulse/"+f),
  "native/Sources/ForeignViewsNative/Renderer.swift", "native/Sources/ForeignViewsNative/Controls.swift",
  "native/Sources/ForeignViewsNative/Scheduler.swift", "native/Sources/ForeignViewsNative/Effects.swift",
  "native/Sources/ForeignViewsNative/Bridge.swift", "native/Sources/ForeignViewsNative/WindowPresentation.swift",
  "packages/core/src/clock.ts", "packages/core/src/interval.ts",
  ...(jsc ? [
    "benchmarks/windows/ObserverMain.swift","tools/modules.ts","tools/embed.ts",
    "benchmarks/pulse/jsc-react.ts","benchmarks/pulse/jsc-solid.ts",
    "native/Sources/ForeignViewsEmbedded/Standalone.swift","native/Sources/ForeignViewsEmbedded/ScriptWorker.swift",
    "packages/core/src/embedded/connect.ts","packages/core/src/embedded/window.ts",
  ] : []),
  "apps/pulse/model.ts","apps/pulse/App.tsx","apps/pulse-solid/App.tsx",
]);
const smoke = process.argv.includes("--smoke");
const frames = process.argv.includes("--frames");
const rounds = smoke ? 1 : variants.length;
const mode = (frames ? "frames" : "cpu") + (smoke ? "-smoke" : "");
const trials: Trial[] = [];
const output = ".build/bench/pulse-" + (jsc ? "jsc-" : "") + mode + ".json";

await withApps(import.meta.dir,programs,async apps=>{
  const bundles = Object.fromEntries(variants.map(name=>{
    const {executable,...meta} = apps[name];
    return [name,meta];
  }));
  const report = {env,input:"accessibility",observer:{Bun:"ffi",SwiftUI:"state",...(jsc && {JavaScriptCore:"trace"})},
    started:new Date().toISOString(),mode,rounds,bundles,trials};
  try {
    for (let round=0;round<rounds;round++) {
      for (const name of order(variants,round)) {
        const trial: Trial = {name,round,...launch<Result>(apps[name],mode,smoke ? 25_000 : 100_000)};
        trials.push(trial);
        assert.equal(trial.info.scale,trials[0].info.scale);
        assert.equal(trial.info.maxHz,trials[0].info.maxHz);
        assert.equal(trial.info.tickMs,trials[0].info.tickMs);
        assert.equal(trial.reduceMotion,trials[0].reduceMotion);
        validate(trial,frames,smoke);
        if (name !== "SwiftUI") {
          const other = trials.find(t=>t.name!=="SwiftUI")!;
          assert.deepEqual(packetSequence(trial),packetSequence(other),"Different non-playback update sizes");
        }
        console.error(round+1,name,trial.toggles.length+trial.shifts.length,"edits ·",
          trial.playback.writes.length-2,"ticks ·",trial.frames,"complete samples");
      }
    }
    const summary = Object.fromEntries(variants.map(name=>[name,summarize(trials.filter(t=>t.name===name),frames)]));
    await Bun.write(output,JSON.stringify({...report,ok:true,summary},null,2)+"\n");
    console.log(JSON.stringify(summary,null,2));
    console.error("Verified",mode,output);
  } catch (error) {
    await Bun.write(output,JSON.stringify({...report,ok:false,error:String(error)},null,2)+"\n");
    throw error;
  }
},{files:["Commit.swift","Frames.swift"],accessibility:true});
