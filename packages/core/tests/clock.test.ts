import { expect, test } from "bun:test";
import { repeat } from "../src/interval";
import { createTestClock } from "../src/testing";

test("test clocks run deadlines in order, including cancellations and nested work", () => {
  const log: string[] = [];
  const clock = createTestClock();
  const cancel = clock.every(2.5, () => {
    log.push("tick " + clock.now);
    if (clock.now === 5) cancel();
  });
  clock.after(5, () => {
    log.push("first");
    clock.after(0, () => log.push("nested"));
  });
  clock.after(5, () => log.push("second"));
  clock.after(1, () => log.push("start"));
  clock.advanceBy(4.5);
  expect(log).toEqual(["start", "tick 2.5"]);
  expect(clock.pending).toBe(3);
  clock.advanceTo(5);
  expect(log).toEqual(["start", "tick 2.5", "tick 5", "first", "second", "nested"]);
  cancel();
  clock.advanceBy(20);
  expect(clock.now).toBe(25);
  expect(clock.pending).toBe(0);
});

test("advancement is isolated, monotonic and recoverable after a throwing callback", () => {
  const clock = createTestClock(), other = createTestClock();
  const task = () => {};
  for (const bad of [-1, NaN, Infinity]) {
    expect(() => clock.advanceBy(bad)).toThrow();
    expect(() => clock.after(bad, task)).toThrow();
    expect(() => clock.every(bad, task)).toThrow();
  }
  expect(() => clock.every(0, task)).toThrow();
  clock.after(2, () => clock.advanceBy(1));
  clock.after(3, task);
  expect(() => clock.advanceTo(10)).toThrow("during a callback");
  expect(clock.now).toBe(2);
  expect(() => clock.advanceTo(1)).toThrow();
  clock.advanceBy(4);
  expect(clock.now).toBe(6);
  expect(clock.pending).toBe(0);
  expect(other.now).toBe(0);
});

function delayed() {
  let now = 0;
  let active: { at:number; run():void } | undefined;
  return {
    get now() { return now; },
    get next() { return active?.at; },
    after(ms:number, run:()=>void) {
      if (active) throw Error("Timer overlap");
      const entry = active = {at:now+ms,run};
      return () => { if (active === entry) active = undefined; };
    },
    set(time:number) { now = time; },
    wake(time:number) {
      now = time;
      const deliver = active?.run;
      active = undefined;
      deliver?.();
    },
  };
}

test("a late timer and a slow callback preserve the original deadlines", () => {
  const source = delayed();
  const ticks: number[] = [];
  const cancel = repeat(source,125,()=>{
    ticks.push(source.now);
    source.set(source.now + 24);
    if (ticks.length === 4) cancel();
  });
  expect(source.next).toBe(125);
  source.wake(124);
  expect(ticks).toEqual([]);
  expect(source.next).toBe(125);
  source.wake(127);
  expect(source.next).toBe(250);
  source.wake(253);
  expect(source.next).toBe(375);
  source.wake(999);
  expect(ticks).toEqual([127,253,999]);
  expect(source.next).toBe(1125);
  source.wake(1126);
  expect(source.next).toBeUndefined();
  source.wake(1250);
  expect(ticks).toEqual([127,253,999,1126]);
  cancel();
});

test("fractional periods round only the wakeup, and long waits are bounded", () => {
  const source = delayed();
  let ticks = 0;
  const task = () => { ticks++; };
  for (const bad of [0, NaN, -1, Infinity]) expect(()=>repeat(source,bad,task)).toThrow();
  const cancel = repeat(source,2.5,task);
  expect(source.next).toBe(3);
  source.wake(3);
  expect(source.next).toBe(5);
  source.wake(5);
  expect(source.next).toBe(8);
  cancel();
  const end = repeat(source,2**32,task);
  expect(source.next).toBe(5 + 0x7fffffff);
  source.wake(5 + 0x7fffffff);
  expect(ticks).toBe(2);
  end();
  expect(source.next).toBeUndefined();
});
