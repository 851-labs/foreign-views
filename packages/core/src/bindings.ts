type Subscribe = (notify: () => void) => () => void;

export interface Binding<T> {
  get(): T;
  subscribe: Subscribe;
  map<U>(project: (value: T) => U): Binding<U>;
}

export interface Signal<T> extends Binding<T> {
  set(value: T): void;
}

export interface StyleBindings {
  disabled?: Binding<boolean>;
  opacity?: Binding<number>;
}
export interface ControlBindings extends StyleBindings {
  selected?: Binding<boolean>;
}

/** A text binding owns the label and can also drive its color and opacity. */
export type BoundText = string | number | {
  text: string | number;
  color?: number;
  opacity?: number;
};

/** Adapt a store with immutable snapshots. Constructing or mapping a binding
 * does not read the store or subscribe to it. */
export function binding<T>(get: () => T, subscribe: Subscribe): Binding<T> {
  return {
    get, subscribe,
    map<U>(project: (value: T) => U) {
      let initialized = false, previous: T, result: U;
      return binding(() => {
        const value = get();
        if (!initialized || !Object.is(value, previous)) {
          result = project(value);
          previous = value;
          initialized = true;
        }
        return result;
      }, subscribe);
    },
  };
}

export function signal<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const source = binding(() => value, notify => {
    listeners.add(notify);
    return () => { listeners.delete(notify); };
  });
  return {
    ...source,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const notify of listeners) notify();
    },
  };
}
