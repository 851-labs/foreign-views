import { expect, test } from "bun:test";
import { distribution, order } from "../../benchmarks/windows/stats";

test("each window gets the same number of first and last positions and its own samples", () => {
  for (const length of [3,6]) {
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
