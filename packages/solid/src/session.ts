import { hotSlot } from "@foreign-views/core";
import { createSignal, getOwner, onCleanup, untrack } from "./client";

/** Capture plain data just before a development edit and rebuild the
 * owner-local state from it. Never transfer proxies or setters by default. */
export function createHotState<T, State>(
  key: string, initial: T, create: (saved: T) => State, capture: (current: State) => T, version = 1,
) {
  const slot = getOwner() ? hotSlot<T>("solid", key, version) : undefined;
  const state = create(slot?.saved ? slot.saved.value : initial);
  if (slot) onCleanup(slot.track(() => untrack(() => capture(state))));
  return state;
}

/** Restore the last signal value on a development owner replacement. */
export function createHotSignal<T>(key: string, initial: T, version = 1) {
  return createHotState(key, initial, value => createSignal<T>(value), ([get]) => get(), version);
}
