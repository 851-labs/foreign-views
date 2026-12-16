import { hotSlot } from "@foreign-views/core";
import { createSignal, getOwner, onCleanup, untrack } from "./client";

/** Restore the last signal value on a development owner replacement. */
export function createHotSignal<T>(key: string, initial: T, version = 1) {
  const slot = getOwner() ? hotSlot<T>("solid", key, version) : undefined;
  const signal = createSignal<T>(slot?.saved ? slot.saved.value : initial);
  if (slot) onCleanup(slot.track(() => untrack(signal[0])));
  return signal;
}
