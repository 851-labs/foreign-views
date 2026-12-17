// Server output and the first hydration pass must agree. Subsequent client
// navigations (and the offline reader) can render interactive controls directly.
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
export function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
