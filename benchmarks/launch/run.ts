import { strict as assert } from "node:assert";
import { nativeSources } from "../../packages/core/src/native-paths";
import { environment, launch, withApps, type Usage, type WindowInfo } from "../windows/build";
import { distribution, order } from "../windows/stats";
import { measureLabel, type Observation } from "./label";
import { requireDisplay } from "../../tools/check/verification";

requireDisplay("The window launch benchmark");

type Base = {info:WindowInfo};
type Memory = Base & {footprintMiB:number; idle:Usage; samples:[]};
type Text = Omit<Observation, "start">;

const bun = {
  SwiftUI:"SwiftUI", React:{entry:"react.tsx"}, AppKit:"AppKit",
  Solid:{entry:"solid.tsx",solid:true}, TSAppKit:{entry:"appkit.ts"}, TSSwiftUI:{entry:"swiftui.ts"},
} as const;
const jsc = process.argv.includes("--jsc");
const programs = { ...bun, ...(jsc ? {
  JSCAppKit:{...bun.TSAppKit,jsc:true}, JSCSwiftUI:{...bun.TSSwiftUI,jsc:true},
  JSCReact:{...bun.React,jsc:true}, JSCSolid:{...bun.Solid,jsc:true},
} : {}) };
type Variant = keyof typeof programs;
const variants = Object.keys(programs) as Variant[];
const env = await environment(["options.ts","swiftui.ts","appkit.ts","solid.tsx","react.tsx",
  "Reference.swift","Measure.swift","run.ts","label.ts"].map(f=>"benchmarks/launch/"+f)
  .concat(["Scheduler","Bridge","WindowPresentation"].map(f=>nativeSources+"/ForeignViewsNative/"+f+".swift"))
  .concat(jsc ? ["benchmarks/windows/ObserverMain.swift","tools/cli/modules.ts","tools/cli/embed.ts",
    nativeSources+"/ForeignViewsEmbedded/Standalone.swift","packages/core/src/embedded/window.ts"] : []));
const smoke = process.argv.includes("--smoke");
const rounds = smoke ? 1 : 2*variants.length;
const warmups = smoke ? 0 : 2;
const output = ".build/bench/launch" + (jsc ? "-jsc" : "") + (smoke ? "-smoke" : "") + ".json";
const images: (Observation & {name: Variant; round: number; keyMs: number} & ReturnType<typeof measureLabel>)[] = [];
const resources: (Memory & {name:Variant; round:number; start:number; keyMs:number})[] = [];

function check(trial:Base) {
  const {width,height,scale,maxHz} = trial.info;
  assert.equal(width,1280);
  assert.equal(height,720);
  assert(Number.isInteger(scale) && scale >= 1 && scale <= 4);
  assert.equal(scale,images[0]?.info.scale ?? scale);
  assert.equal(maxHz,images[0]?.info.maxHz ?? maxHz);
}

await withApps(import.meta.dir, programs, async built => {
  const bundles = Object.fromEntries(variants.map(name=>{
    const {executable,...meta} = built[name];
    return [name,meta];
  }));
  const report = {env,started:new Date().toISOString(),warmups,rounds,bundles,images,resources};
  try {
    // Key-window time is taken in the no-capture process. Repeat from
    // launch to verify pixels, keeping sampler setup inside that interval.
    for (const mode of ["label","memory"]) {
      for (let round = -warmups; round < rounds; round++) {
        const sequence = order(variants,round < 0 ? round+warmups : round);
        if (mode === "memory") sequence.reverse();
        for (const name of sequence) {
          const app = built[name];
          if (mode === "memory") {
            const trial = launch<Memory>(app,mode);
            check(trial);
            assert(trial.samples.length === 0 && trial.footprintMiB > 0);
            assert(trial.idle.wallMs >= 980 && trial.idle.processMs >= 0);
            resources.push({name,round,...trial});
          } else {
            const trial = launch<Text>(app,mode);
            check(trial);
            const first = images[0];
            const result = measureLabel(trial, first?.samples[first.firstMatch].ink);
            images.push({name,round,...trial,...result});
          }
        }
        console.error(mode, round < 0 ? "warm-up" : round+1, sequence.join(" "));
      }
    }
    const summary = Object.fromEntries(variants.map(name=>{
      const live = images.filter(v=>v.name===name && v.round>=0);
      const idle = resources.filter(v=>v.name===name && v.round>=0);
      assert(live.length === rounds && idle.length === rounds);
      return [name,{
        keyMs:distribution(idle.map(v=>v.keyMs)),
        firstInkMs:distribution(live.map(v=>v.firstInkMs)),
        textUpperBoundMs:distribution(live.map(v=>v.textMs)),
        footprintMiB:distribution(idle.map(v=>v.footprintMiB)),
        idleCPUPercent:distribution(idle.map(v=>v.idle.processPercent)),
        bundleMiB:+(built[name].packageBytes / 2**20).toFixed(3),
      }];
    }));
    await Bun.write(output,JSON.stringify({...report,ok:true,summary}, null, 2)+"\n");
    console.log(JSON.stringify(summary,null,2));
    console.error("Verified",images.length,"labels and",resources.length,"uncaptured launches ·",output);
  } catch (e) {
    await Bun.write(output,JSON.stringify({...report,ok:false,error:String(e)},null,2)+"\n");
    throw e;
  }
});
