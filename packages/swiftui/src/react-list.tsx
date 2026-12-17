import { Fragment, useState, type Key, type ReactNode } from "react";
import type { Style } from "@foreign-views/core";
import * as tags from "@foreign-views/core/tags";
import { hostComponent } from "@foreign-views/react";

export const FixedRows = /* @__PURE__ */ hostComponent("FixedRows", tags.FixedRows);

export type ListProps<T> = Style & {
  data: readonly T[];
  rowHeight: number;
  keyOf: (item: T) => Key;
  children: (item: T, index: number) => ReactNode;
  indicator?: boolean;
  /** Mount the whole React dataset only when offscreen row state is needed. */
  windowed?: boolean;
};

/** SwiftUI owns scrolling. React keeps the viewport plus extra rows on either
 * side. Store durable item state above this component when windowing is on. */
export function List<T>({data, rowHeight, keyOf, children, windowed = true, ...style}: ListProps<T>) {
  const [range, setRange] = useState({first: 0, count: 64});
  if (!(Number.isFinite(rowHeight) && rowHeight >= 1)) throw new Error("List needs a rowHeight of at least one point");
  const first = windowed ? Math.min(range.first, Math.max(0, data.length - range.count)) : 0;
  const rows = windowed ? data.slice(first, first + range.count) : data;
  return <FixedRows {...style} rowHeight={rowHeight} itemCount={data.length}
    first={windowed ? first : undefined} onRange={setRange}>
    {rows.map((item, i) => <Fragment key={keyOf(item)}>{children(item, i+first)}</Fragment>)}
  </FixedRows>;
}
