import { ModuleView, defineNativeView, type NativeProps } from "@foreign-views/core";

export type TableColumn = {
  title: string;
  width: number;
  minWidth?: number;
  mono?: boolean;
  secondary?: boolean;
  bold?: boolean;
  /** Plain cell values remain accessible even when colored. */
  colors?: Readonly<Record<string, number>>;
};
export interface TableRow { id: string; cells: readonly string[] }

export const table = defineNativeView({
  name: "appkit.table@1", binary: true,
  props: {
    columnSpec: "string", revision: "integer", selection: "string?", rowHeight: "number?",
    query: "string?", filterColumn: "integer?", filterValue: "string?", focusToken: "integer?",
    header: "boolean?", alternating: "boolean?", revealToken: "integer?", reuse: "boolean?", selectFirst: "boolean?",
  },
  events: { onSelect: "string", onActivate: "string", onCount: "integer" },
});

const encoder = new TextEncoder();
const capacity = 60 * 1024 * 1024;

/** One immutable snapshot, length-prefixed UTF-8. Only a key crosses on selection. */
export function packRows(rows: readonly TableRow[], columns: number) {
  if (rows.length > 1_000_000 || !Number.isInteger(columns) || columns < 1 || columns > 64)
    throw RangeError("Expected at most one million rows with 1–64 columns");
  const unique = new Set<string>();
  let bytes: Uint8Array<ArrayBuffer> = new Uint8Array(Math.min(capacity, Math.max(128, rows.length * 64)));
  let words = new DataView(bytes.buffer);
  let pos = 8;
  words.setUint32(0, rows.length, true);
  words.setUint32(4, columns, true);
  function write(value: string) {
    if (typeof value !== "string" || !value.isWellFormed()) throw TypeError("Expected well-formed UTF-8 text");
    const limit = 4 + pos + value.length * 3;
    if (limit > bytes.length && bytes.length < capacity) {
      const larger = new Uint8Array(Math.min(capacity, Math.max(limit, bytes.length * 2)));
      larger.set(bytes);
      bytes = larger;
      words = new DataView(bytes.buffer);
    }
    const result = encoder.encodeInto(value, bytes.subarray(pos + 4));
    if (pos + 4 > capacity || result.read !== value.length) throw RangeError("Table snapshot exceeds 60 MiB");
    words.setUint32(pos, result.written, true);
    pos += 4 + result.written;
  }
  for (const row of rows) {
    if (!row.id || unique.has(row.id)) throw Error("Each table record needs a unique nonempty id");
    unique.add(row.id);
    if (row.cells.length !== columns) throw Error("Expected " + columns + " cells in " + row.id);
    write(row.id);
    for (const cell of row.cells) write(cell);
  }
  return bytes.subarray(0, pos);
}

export function describeColumns(columns: readonly TableColumn[]) {
  if (columns.length < 1 || columns.length > 64) throw RangeError("Expected 1–64 columns");
  for (const c of columns) {
    const min = c.minWidth ?? 24;
    if (!Number.isFinite(c.width) || !Number.isFinite(min) || c.width < min || min < 1 ||
        c.width > 100_000 || typeof c.title !== "string") throw RangeError("Invalid column title or width");
  }
  return JSON.stringify(columns);
}

type Properties = NativeProps<typeof table>;
export type TableOptions = Omit<Properties, "revision" | "columnSpec" | "data"> & {
  columns: readonly TableColumn[];
  rows?: readonly TableRow[];
};

export class NSTableView extends ModuleView<typeof table> {
  private readonly count: number;
  constructor({ columns, rows = [], ...props }: TableOptions) {
    super(table, { ...props, columnSpec: describeColumns(columns), revision: 1, data: packRows(rows, columns.length) });
    this.count = columns.length;
  }
  replaceRows(rows: readonly TableRow[]) {
    return this.set({ revision: this.props.revision + 1, data: packRows(rows, this.count) });
  }
  reveal(id: string) {
    if (!id) throw Error("Missing record id");
    return this.set({ selection: id, revealToken: (this.props.revealToken ?? 0) + 1 });
  }
  focus() { return this.set({ focusToken: (this.props.focusToken ?? 0) + 1 }); }
}
