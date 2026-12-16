import { strict as assert } from "node:assert";

// Sweep each participant through every launch position. Reverse the
// cycle on alternating blocks to vary which application came before it.
export function order<T>(items: readonly T[], round: number): T[] {
  assert(items.length && Number.isInteger(round) && round >= 0);
  const rotate = round % items.length;
  const list = [...items.slice(rotate), ...items.slice(0,rotate)];
  return Math.floor(round / items.length) % 2 === 0 ? list : list.reverse();
}

export function distribution(values:number[]) {
  assert(values.length && values.every(Number.isFinite));
  const sorted = values.toSorted((a,b)=>a-b);
  const n = sorted.length;
  const mid = Math.floor(n/2);
  const median = n % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2;
  const round = (v:number)=>+v.toFixed(3);
  return {
    n, min:round(sorted[0]), median:round(median), p95:round(sorted[Math.ceil(n * .95)-1]), max:round(sorted[n-1]),
  };
}
