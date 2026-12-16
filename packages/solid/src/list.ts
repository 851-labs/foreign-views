import type { Accessor, JSX } from "solid-js";
import type { Style } from "@glasswave/core";
import { createComponent, createMemo, createSignal, mapArray, mergeProps, splitProps } from "../client";
import { FixedRows } from "./components";

export type ListProps<T> = Style & {
  data: readonly T[];
  rowHeight: number;
  keyOf: (item: T) => string | number | bigint;
  /** Both accessors follow the same key across replacements and moves. */
  children: (item: Accessor<T>, index: Accessor<number>) => JSX.Element;
  indicator?: boolean;
  windowed?: boolean;
};

/** Native scrolling supplies a range including overscan. Only rows that
 * leave that range (or disappear from the data) lose their Solid owners. */
export function List<T>(props: ListProps<T>): JSX.Element {
  const [local, style] = splitProps(props, ["data", "rowHeight", "keyOf", "children", "windowed"]);
  const [range, setRange] = createSignal({ first: 0, count: 64 });
  const page = createMemo(() => {
    const { data, keyOf, windowed = true } = local;
    const first = windowed ? Math.min(range().first, Math.max(0, data.length - range().count)) : 0;
    const items = windowed ? data.slice(first, first + range().count) : data;
    const keys = items.map(keyOf);
    if (new Set(keys).size !== keys.length) throw Error("List keys must be unique");
    return { first, items, keys };
  });
  const rows = createMemo(mapArray(() => page().keys, (_, offset) => {
    const item = createMemo(() => page().items[offset()]);
    const index = createMemo(() => page().first + offset());
    return local.children(item, index);
  }));
  return createComponent(FixedRows, mergeProps(style, {
    get rowHeight() {
      const height = local.rowHeight;
      if (!Number.isFinite(height) || height < 1) throw Error("List needs a rowHeight of at least one point");
      return height;
    },
    get itemCount() { return local.data.length; },
    get first() { return local.windowed === false ? undefined : page().first; },
    onRange: setRange,
    get children() { return rows(); },
  }));
}
