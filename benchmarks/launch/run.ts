import { strict as assert } from "node:assert";
import { environment, launch, withApps, type Usage, type WindowInfo } from "../windows/build";
import { distribution, order } from "../windows/stats";

type Ink = {x:number; y:number; width:number; height:number; count:number; hash:string};
type Sample = {requestedAt:number; returnedAt:number; ink?:Ink};
type Base = {info:WindowInfo};
type Memory = Base & {footprintMiB:number; idle:Usage; samples:[]};
type Text = Base & {samples:Sample[]; firstMatch:number};

const programs = {
  SwiftUI:"SwiftUI", React:{entry:"react.tsx"}, AppKit:"AppKit",
  Solid:{entry:"solid.tsx",solid:true}, TSAppKit:{entry:"appkit.ts"}, TSSwiftUI:{entry:"swiftui.ts"},
} as const;
type Variant = keyof typeof programs;
const variants = Object.keys(programs) as Variant[];
const env = await environment(["options.ts","swiftui.ts","appkit.ts","solid.tsx","react.tsx",
  "Reference.swift","Measure.swift","run.ts"].map(f=>"benchmarks/launch/"+f));
const smoke = process.argv.includes("--smoke");
const rounds = smoke ? 1 : 12;
const warmups = smoke ? 0 : 2;
const output = ".build/bench/launch" + (smoke ? "-smoke" : "") + ".json";
const images: (Text & {name:Variant; round:number; start:number; keyMs:number; textMs:number})[] = [];
const resources: (Memory & {name:Variant; round:number; start:number; keyMs:number})[] = [];

function check(trial:Base) {
  const {width,height,scale,maxHz} = trial.info;
  assert.equal(width,1280);
  assert.equal(height,720);
  assert(Number.isInteger(scale) && scale >= 1 && scale <= 4);
  assert.equal(scale,images[0]?.info.scale ?? scale);
  assert.equal(maxHz,images[0]?.info.maxHz ?? maxHz);
}

function checkText(trial:Text & {start:number}) {
  check(trial);
  const {samples,firstMatch,info:{scale,tickMs,keyAt}} = trial;
  assert(firstMatch >= 0 && firstMatch === samples.length - 3);
  let prev = keyAt;
  for (const sample of samples) {
    assert(sample.requestedAt >= prev && sample.returnedAt > sample.requestedAt);
    prev = sample.returnedAt;
  }
  const matched = samples[firstMatch];
  const ink = matched.ink;
  assert(ink && ink.width/scale > 145 && ink.width/scale < 210 && ink.height/scale > 20 && ink.height/scale < 38);
  assert(Math.abs((ink.x + ink.width/2)/scale - 640) <= 3);
  assert(Math.abs((ink.y + ink.height/2)/scale - 360) <= 5);
  assert(ink.count/(scale*scale) > 700 && ink.count/(scale*scale) < 2200);
  for (const observation of samples.slice(firstMatch+1)) assert.deepEqual(observation.ink,ink);
  if (images.length) {
    const first = images[0];
    assert.deepEqual(ink,first.samples[first.firstMatch].ink,"Rendered ink differs from the SwiftUI reference");
  }
  return (matched.returnedAt-trial.start)*tickMs;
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
            images.push({name,round,...trial,textMs:checkText(trial)});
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
