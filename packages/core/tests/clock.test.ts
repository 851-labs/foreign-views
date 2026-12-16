import { expect, test } from "bun:test";
import { createTestClock } from "../testing";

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
