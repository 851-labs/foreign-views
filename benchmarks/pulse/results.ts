import { strict as assert } from "node:assert";
import { editPattern, initialPattern, stepDuration, windowSize } from "../../apps/pulse/src/model";
import type { Usage, WindowInfo } from "../windows/build";
import { distribution } from "../windows/stats";

export type Host = "SwiftUI" | "React" | "Solid" | "JSCReact" | "JSCSolid";
type Commit = {
  at:number; bytes?:number; commands?:number; nodes?:number; properties?:number;
  encodeMs?:number; nativeMs?:number;
};
type Edit = {
  start:number; write:Commit; mainMs:number; intervalMs:number;
  motionAt?:number; matchedAt?:number; samples:number; pattern:{rows:number[]};
};
type Step = {step:number; at:number};
export type Result = {
  info:WindowInfo; reduceMotion:boolean; mount:Commit;
  toggles:Edit[]; shifts:Edit[]; setup:Edit[];
  playback:{play:number;pause:number;writes:Commit[];observed:Step[];playing:Usage;idle:Usage};
  frames:number; incomplete:number; rejected:number;
};
export type Trial = Result & {name:Host;round:number;start:number;keyMs:number};
const period = stepDuration(120);
const masks = (state:ReturnType<typeof initialPattern>) =>
  state.map(row=>row.pads.reduce((n,v,i)=>v ? n | 1<<i : n,0));

export function validate(t:Trial, frames:boolean, smoke:boolean) {
  const count = smoke ? 3 : 101;
  assert.equal(t.info.width,windowSize.width);
  assert.equal(t.info.height,windowSize.height);
  assert.equal(t.toggles.length,count);
  assert.equal(t.shifts.length,count);
  assert.equal(t.setup.length,3);
  assert.equal(t.frames > 0,frames);
  const all = [...t.toggles,t.setup[0],...t.shifts,...t.setup.slice(1)];
  const p = t.playback;
  const changes = [t.mount,...all.map(e=>e.write),...p.writes];
  let last = t.start;
  for (const c of changes) {
    assert(c.at > last && Number.isSafeInteger(c.at));
    last = c.at;
    if (t.name === "SwiftUI") assert.deepEqual(c,{at:c.at});
    else {
      assert(c.bytes! > 0 && c.properties! > 0 && c.commands! > 0 && c.nodes === t.mount.nodes);
      assert(c.encodeMs! >= 0 && c.nativeMs! >= 0);
    }
  }
  const original = masks(initialPattern());
  const score = initialPattern();
  let shifted = initialPattern();
  for (let i=0;i<count;i++) {
    score[0].pads[0] = !score[0].pads[0];
    assert.deepEqual(t.toggles[i].pattern.rows,masks(score));
    shifted = editPattern(shifted,"Shift");
    assert.deepEqual(t.shifts[i].pattern.rows,masks(shifted));
  }
  for (const e of t.setup) assert.deepEqual(e.pattern.rows,original);
  for (const e of all) {
    assert(e.start < e.write.at && e.mainMs >= 0 && e.intervalMs >= 180);
    if (frames) {
      assert(e.samples > 0 && e.motionAt! >= e.start && e.matchedAt! >= e.motionAt!);
    } else assert(e.samples === 0 && e.motionAt === undefined && e.matchedAt === undefined);
  }
  assert(p.play > all.at(-1)!.write.at && p.play < p.writes[0].at && p.pause > p.writes.at(-2)!.at);
  assert(p.pause < p.writes.at(-1)!.at && p.idle.wallMs >= 980);
  const n = p.writes.length - 2;
  assert(n >= (smoke ? 6 : 40) && n <= (smoke ? 10 : 51), "Unexpected tempo");
  if (frames) {
    assert(p.observed.length > 0);
    assert.equal(p.observed.at(-1)!.step,n % 16);
    assert(p.observed.length <= n);
    let cursor = 0, index = 0, at = p.play;
    for (const obs of p.observed) {
      assert(obs.at > at && obs.at <= p.pause + 250/t.info.tickMs);
      assert(obs.step >= 0 && obs.step < 16 && obs.step !== cursor);
      index += (obs.step - cursor + 16) % 16;
      cursor = obs.step;
      at = obs.at;
    }
    assert(index <= n,"Extra or reversed step during playback");
  } else assert.equal(p.observed.length,0);
}

export function packetSequence(t:Trial) {
  return [t.mount,...[...t.toggles,...t.shifts,...t.setup].map(e=>e.write)]
    .map(c=>[c.bytes,c.properties,c.commands,c.nodes]);
}

export function summarize(trials:Trial[],frames:boolean) {
  const timing = (key:"toggles"|"shifts")=>{
    const edits = (metric:(e:Edit)=>number) => ({
      first:distribution(trials.map(t=>metric(t[key][0]))),
      following:distribution(trials.flatMap(t=>t[key].slice(1).map(metric))),
    });
    const tick = trials[0].info.tickMs;
    return {
      writeMs:edits(e=>(e.write.at-e.start)*tick), mainMs:edits(e=>e.mainMs),
      motionMs:frames ? edits(e=>(e.motionAt!-e.start)*tick) : undefined,
      matchedMs:frames ? edits(e=>(e.matchedAt!-e.start)*tick) : undefined,
      bridge:trials[0].name === "SwiftUI" ? undefined : {
        bytes:edits(e=>e.write.bytes!), properties:edits(e=>e.write.properties!),
        nativeMs:edits(e=>e.write.nativeMs!), encodeMs:edits(e=>e.write.encodeMs!),
      },
    };
  };
  const gaps = (observations:(result:Trial)=>{at:number}[]) => trials.flatMap(t=>{
    const ticks = observations(t);
    return ticks.slice(1).map(({at},i)=>(at-ticks[i].at)*t.info.tickMs);
  });
  const stats = (intervals:number[])=>({
    intervalsMs:distribution(intervals),
    absoluteDeviationMs:distribution(intervals.map(d=>Math.abs(d-period))),
    overOneAndHalfPeriods:intervals.filter(d=>d>1.5*period).length,
  });
  const phase = (step: (t: Trial) => number) => distribution(trials.map(t => {
    const i = step(t);
    return (t.playback.writes[i].at - t.playback.play) * t.info.tickMs - i*period;
  }));
  const ticks = trials.reduce((s,t)=>s+t.playback.writes.length-2,0);
  const seen = trials.reduce((s,t)=>s+t.playback.observed.length,0);
  return {
    toggles:timing("toggles"), shifts:timing("shifts"),
    playback:{
      ticks, expected:trials.length*(trials[0].toggles.length === 3 ? 8 : 48),
      write:stats(gaps(t=>t.playback.writes.slice(1,-1))),
      // Signed lateness relative to pressing Play, including the cost of
      // handing control to the renderer and starting its repeating timer.
      phaseMs:{
        first:phase(()=>1),
        step32:trials[0].toggles.length === 3 ? undefined : phase(()=>32),
        last:phase(t=>t.playback.writes.length-2),
      },
      sample:frames ? {seen,unobserved:ticks-seen,...stats(gaps(t=>t.playback.observed))} : undefined,
      playingCPUPercent:distribution(trials.map(t=>t.playback.playing.processPercent)),
      idleCPUPercent:distribution(trials.map(t=>t.playback.idle.processPercent)),
    },
  };
}
