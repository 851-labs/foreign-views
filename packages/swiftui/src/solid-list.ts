import type { Accessor } from "solid-js";
import type { Style } from "@foreign-views/core";
import * as tags from "@foreign-views/core/tags";
import { hostComponent, type JSX } from "@foreign-views/solid";
import { createComponent, createMemo, createRenderEffect, createSignal, mapArray, mergeProps, splitProps } from "@foreign-views/solid/client";

export const FixedRows = /* @__PURE__ */ hostComponent("FixedRows", tags.FixedRows);

type Key = string | number | bigint;
export type ListProps<T> = Style & {
  data: readonly T[];
  rowHeight: number;
  keyOf: (item: T) => Key;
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
  const [page, display] = createSignal<{
    first?: number; total: number; height: number; items: readonly T[]; keys: Key[];
  }>({ total: 0, height: 1, items: [], keys: [] });
  // Publish the count, range and items together so a rejected update cannot
  // leave the old rows paired with a new scroll extent.
  createRenderEffect(() => {
    const { data, keyOf, rowHeight, windowed = true } = local;
    if (!Number.isFinite(rowHeight) || rowHeight < 1) throw Error("List needs a rowHeight of at least one point");
    const first = windowed ? Math.min(range().first, Math.max(0, data.length - range().count)) : 0;
    const items = windowed ? data.slice(first, first + range().count) : data;
    const keys = items.map(keyOf);
    if (new Set(keys).size !== keys.length) throw Error("List keys must be unique");
    display({ first: windowed ? first : undefined, total: data.length, height: rowHeight, items, keys });
  });
  const rows = createMemo(mapArray(() => page().keys, (_, offset) => {
    const item = createMemo(() => page().items[offset()]);
    const index = createMemo(() => (page().first ?? 0) + offset());
    return local.children(item, index);
  }));
  return createComponent(FixedRows, mergeProps(style, {
    get rowHeight() { return page().height; },
    get itemCount() { return page().total; },
    get first() { return page().first; },
    onRange: setRange,
    get children() { return rows(); },
  }));
}
