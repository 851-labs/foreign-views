import { useLayoutEffect, useState, type Dispatch, type SetStateAction } from "react";
import { hotSlot } from "@foreign-views/core";

/** Restore a committed value by key on development remounts. */
export function useHotState<T>(
  key: string, initial: T | (() => T), version = 1,
): [T, Dispatch<SetStateAction<T>>] {
  const slot = hotSlot<T>("react", key, version);
  const initialize = () => slot?.saved
    ? slot.saved.value
    : typeof initial === "function" ? (initial as () => T)() : initial;
  const [value, set] = useState<T>(initialize);
  // A compatible refresh can retain the hook itself even after the version
  // has changed. Reset its value before committing the new component.
  const [id, setId] = useState(slot?.id);
  if (slot && id !== slot.id) {
    setId(slot.id);
    set(initialize);
  }
  useLayoutEffect(() => slot?.track(() => value), [slot?.id, value]);
  return [value, set];
}
