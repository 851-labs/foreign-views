import type { Clock } from "./clock";

/** Schedule on the original beat grid. A delayed event loop delivers one
 * callback, then skips past missed deadlines without a burst of catch-up
 * work. Only one timer is live, including when the callback cancels it. */
export function repeat(clock: Pick<Clock, "after" | "now">, ms: number, callback: () => void) {
  const start = clock.now;
  let due = start + ms;
  if (!Number.isFinite(due) || !(due > start))
    throw RangeError("Expected a finite positive interval");
  let stopped = false;
  let cancel = arm();
  function arm() {
    // Both underlying timer APIs use integral milliseconds and a signed
    // 32-bit delay. Resample the monotonic clock even on early wakeups.
    const delay = Math.max(1, Math.min(0x7fffffff, Math.ceil(due - clock.now)));
    return clock.after(delay, fire);
  }
  function fire() {
    if (stopped) return;
    if (clock.now < due) { cancel = arm(); return; }
    try { callback(); }
    finally {
      if (!stopped) {
        const now = clock.now;
        due += (1 + Math.floor(Math.max(0, now - due) / ms)) * ms;
        cancel = arm();
      }
    }
  }
  return () => {
    if (stopped) return;
    stopped = true;
    cancel();
  };
}
