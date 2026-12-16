import { repeat } from "./interval";

export type CancelTimer = () => void;
export interface Clock {
  /** Elapsed time in milliseconds from this clock's origin. */
  readonly now: number;
  after(ms: number, callback: () => void): CancelTimer;
  /** Late wakeups skip expired beats. Cancelling from inside the callback is safe. */
  every(ms: number, callback: () => void): CancelTimer;
}

export const systemClock: Clock = {
  get now() { return performance.now(); },
  after(ms, callback) {
    const timer = setTimeout(callback, ms);
    return () => clearTimeout(timer);
  },
  every(ms, callback) {
    return repeat(systemClock, ms, callback);
  },
};
