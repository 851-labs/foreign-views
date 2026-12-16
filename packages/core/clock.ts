export type CancelTimer = () => void;
export interface Clock {
  /** Elapsed time in milliseconds from this clock's origin. */
  readonly now: number;
  after(ms: number, callback: () => void): CancelTimer;
  every(ms: number, callback: () => void): CancelTimer;
}

export const systemClock: Clock = {
  get now() { return performance.now(); },
  after(ms, callback) {
    const timer = setTimeout(callback, ms);
    return () => clearTimeout(timer);
  },
  every(ms, callback) {
    const timer = setInterval(callback, ms);
    return () => clearInterval(timer);
  },
};
