import { sample } from "./simulation";

// A rolling radio scan. Burst mode samples up to 512 rows every 125 ms.
// Each row subscribes to one value so a sweep does not reconcile the catalog.
export class SignalFeed {
  private cursor = 0;
  private values: Int16Array;
  private listeners = new Map<number, Set<() => void>>();
  constructor(readonly count: number) {
    this.values = Int16Array.from({length: count}, (_,i) => Math.round(sample(i, 0, "Signal")));
  }
  read(id: number) { return this.values[id]; }
  observe(id: number, notify: () => void) {
    let listeners = this.listeners.get(id);
    if (!listeners) this.listeners.set(id, listeners = new Set());
    listeners.add(notify);
    return () => {
      if (listeners.delete(notify) && !listeners.size) this.listeners.delete(id);
    };
  }
  private publish(id: number, seconds: number) {
    const next = Math.round(sample(id, seconds, "Signal"));
    if (next === this.values[id]) return;
    this.values[id] = next;
    const listeners = this.listeners.get(id);
    if (listeners) for (const notify of listeners) notify();
  }
  // In windowed mode spend the entire scan budget on the current viewport.
  scanWindow(seconds: number) {
    for (const id of this.listeners.keys()) this.publish(id, seconds);
  }
  scan(seconds: number, batch: number) {
    for (let i = 0; i < Math.min(this.count, batch); i++) {
      const id = this.cursor++;
      if (this.cursor === this.count) this.cursor = 0;
      this.publish(id, seconds);
    }
  }
}
