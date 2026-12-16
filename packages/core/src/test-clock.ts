import type { Clock } from "./clock";
import { batchBindings } from "./tree";

export interface TestClock extends Clock {
  readonly pending: number;
  advanceBy(ms: number): void;
  advanceTo(ms: number): void;
}

type Task = { due: number; period: number; run: () => void };

/** Each callback is a separate synchronous turn. Never patch global timers. */
export function createTestClock(flush: (run: () => void) => void = run => run()): TestClock {
  const tasks = new Set<Task>();
  let now = 0, advancing = false;
  function schedule(ms: number, run: () => void, repeat: boolean) {
    if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(now + ms) || (repeat && now + ms === now))
      throw RangeError("Expected a finite delay and a positive interval");
    const task = { due: now + ms, period: repeat ? ms : 0, run };
    tasks.add(task);
    return () => { tasks.delete(task); };
  }

  function advanceTo(end: number) {
    if (advancing) throw Error("Cannot advance a clock during a callback");
    if (!(end >= now && Number.isFinite(end))) throw RangeError("Expected a finite time at or after now");
    advancing = true;
    try {
      let invoked = 0;
      while (tasks.size) {
        // Insertion order breaks ties, including newly scheduled callbacks.
        let next: Task | undefined;
        for (const task of tasks) if (task.due <= end && (!next || task.due < next.due)) next = task;
        if (!next) break;
        if (++invoked > 100_000) throw Error("Test clock exceeded 100,000 callbacks in a single advance");
        now = next.due;
        if (next.period) next.due += next.period;
        else tasks.delete(next);
        const run = next.run;
        batchBindings(() => flush(run));
      }
      now = end;
    } finally { advancing = false; }
  }

  return {
    get now() { return now; },
    get pending() { return tasks.size; },
    after: (ms, run) => schedule(ms, run, false),
    every: (ms, run) => schedule(ms, run, true),
    advanceBy: ms => advanceTo(now + ms),
    advanceTo,
  };
}
