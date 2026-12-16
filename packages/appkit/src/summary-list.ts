import { ModuleView, defineNativeView, type NativeProps, type NativeRecord } from "@foreign-views/core";
import { summaryListTag } from "./tags/summary-list";

/** A reusable two-line AppKit row. The host never needs the underlying document. */
export interface SummaryRow {
  id: number;
  title: string;
  subtitle: string;
  detail?: string;
  trailing?: string;
  group?: string;
}
export interface SummaryMark { id: number; unread: boolean; flag?: number }

export const summaryList = /* @__PURE__ */ defineNativeView({
  name: summaryListTag, binary: true,
  records: {
    RowAction: {
      id: "string", label: "string", icon: "string?", separatorBefore: "boolean?",
      ifUnread: "boolean?", ifFlagged: "boolean?", exceptGroup: "string?",
    },
    Chosen: { id: "integer", action: "string" },
  },
  props: {
    revision: "integer", selection: "integer?", marks: "string?", label: "string?", actions: "RowAction[]?",
  },
  commands: { focus: "void", reveal: "integer" },
  events: { onSelect: "integer", onAction: "Chosen" },
});

export type SummaryAction = NativeRecord<typeof summaryList, "RowAction">;
export type SummaryListProps = NativeProps<typeof summaryList>;

function checkIDs(items: readonly { id: number }[]) {
  if (items.length > 100_000) throw RangeError("Expected at most 100,000 entries");
  const ids = new Set<number>();
  for (const { id } of items) {
    if (id <= 0 || !Number.isSafeInteger(id) || ids.has(id)) throw RangeError("Expected unique positive row IDs");
    ids.add(id);
  }
}

/** Reuse the buffer and revision while only selection or marks change. */
export function packSummaryRows(rows: readonly SummaryRow[]): Uint8Array {
  checkIDs(rows);
  const data = new TextEncoder().encode(JSON.stringify(rows));
  if (data.byteLength > 32 * 1024 * 1024) throw RangeError("Summary rows exceed 32 MiB");
  return data;
}

export function packSummaryMarks(marks: readonly SummaryMark[]): string {
  checkIDs(marks);
  for (const { flag } of marks) {
    if (flag !== undefined && (!Number.isInteger(flag) || flag < 0 || flag > 0xffffff))
      throw RangeError("Expected an RGB flag color");
  }
  return JSON.stringify(marks);
}

export class SummaryListView extends ModuleView<typeof summaryList> {
  constructor(props: SummaryListProps) { super(summaryList, props); }
}
