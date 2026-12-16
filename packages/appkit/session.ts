import { hotSlot } from "@foreign-views/core";

type Cleanup = () => void;
let cleanups: Cleanup[] | undefined;

/** Register cleanup for this development build, including failed attempts. */
export function onHotDispose(cleanup: Cleanup) {
  cleanups?.push(cleanup);
}

/** Plain data for one live development window. Transfer only on a reload. */
export function createHotState<T>(key: string, initial: T, version = 1): { value: T } {
  const slot = cleanups ? hotSlot<T>("appkit", key, version) : undefined;
  const state = { value: slot?.saved ? slot.saved.value : initial };
  if (slot) onHotDispose(slot.track(() => structuredClone(state.value)));
  return state;
}

// The old owner remains live during staging. Failure disposes only the
// candidate and cannot overwrite the session readers in the working app.
export function stageOwner(apply: () => void) {
  if (cleanups) throw Error("Nested AppKit development build");
  const owned: Cleanup[] = [];
  function dispose() {
    while (owned.length) {
      try { owned.pop()!(); } catch (error) { console.error("Hot disposal failed", error); }
    }
  }
  cleanups = owned;
  try { apply(); }
  catch (error) { dispose(); throw error; }
  finally { cleanups = undefined; }
  return dispose;
}
