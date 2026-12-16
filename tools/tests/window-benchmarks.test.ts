import { expect, test } from "bun:test";
import { measureLabel } from "../../benchmarks/launch/label";
import { distribution, order } from "../../benchmarks/windows/stats";

test("each window gets the same number of first and last positions and its own samples", () => {
  for (const length of [3,6,10]) {
    const keys = Array.from({length},(_,i)=>i);
    const rounds = Array.from({length:2*length},(_,i)=>order(keys,i));
    for (let i=0; i<length; i++) {
      expect(rounds.map(round=>round[i]).sort()).toEqual([...keys,...keys].sort());
      expect(rounds[i+length]).toEqual(rounds[i].toReversed());
    }
    expect(order(keys,0)).toEqual(keys);
  }
});
test("window measurements use a midpoint median and nearest-rank p95 without changing sample order", () => {
  const xs = Array.from({length:100},(_,i)=>100-i);
  expect(distribution(xs)).toEqual({n:100,min:1,median:50.5,p95:95,max:100});
  expect(xs[0]).toBe(100);
  expect(distribution([3.25356]).median).toBe(3.254);
  expect(distribution([1,4,1]).median).toBe(1);
  expect(()=>distribution([1,Infinity])).toThrow();
  expect(()=>distribution([])).toThrow();
});

test("moving ink precedes a stable, matching reference and missing ink is excluded", () => {
  const ink = {x:1116, y:698, width:325, height:55, count:4984, hash:"sample"};
  const samples = [undefined,{...ink,count:3},{...ink,x:1108,hash:"moving"},ink,ink,ink]
    .map((value,i) => ({requestedAt:150+i*200, returnedAt:158+i*200, ink:value}));
  const info = {keyAt:148,tickMs:0.5,scale:2,width:1280,height:720,maxHz:120};
  const trial = {start:100,info,samples};
  expect(measureLabel(trial,ink)).toEqual({firstInk:2,firstMatch:3,firstInkMs:229,textMs:329});
  expect(measureLabel({...trial,samples:samples.slice(3)})).toEqual({
    firstInk:0,firstMatch:0,firstInkMs:329,textMs:329,
  });
  expect(() => measureLabel(trial,{...ink,hash:"another label"})).toThrow();
  expect(() => measureLabel({...trial,samples:samples.slice(-2)})).toThrow();
  samples[5].ink = {...ink,y:699};
  expect(() => measureLabel(trial)).toThrow();
  samples[5].ink = ink;
  samples[1].requestedAt = 149;
  expect(() => measureLabel(trial)).toThrow();
});

test("three identical animation frames and an isolated early match do not end the label trial", () => {
  const ink = {x:1116,y:698,width:325,height:55,count:4984,hash:"e1feb558302aa913"};
  const moving = {...ink,y:697,count:4941,hash:"f8eae8d228c97330"};
  const info = {keyAt:100,tickMs:1,scale:2,width:1280,height:720,maxHz:120};
  const samples = [moving,moving,moving,ink,moving,ink,ink,ink,ink]
    .map((s,i) => ({requestedAt:101+i*50,returnedAt:111+i*50,ink:{...s}}));
  const trial = {start:0,info,samples};
  expect(measureLabel(trial,ink)).toEqual({firstInk:0,firstMatch:5,firstInkMs:111,textMs:361});
  expect(() => measureLabel({...trial,samples:samples.slice(0,-1)},ink)).toThrow("too early");
  expect(() => measureLabel({...trial,samples:samples.map(s=>({...s,ink:moving}))},ink)).toThrow("differs");
});
