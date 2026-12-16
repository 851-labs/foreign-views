import { ModuleView, defineNativeView, type NativeProps } from "@foreign-views/core";
import { tableTag } from "./tags/table";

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

export const table = /* @__PURE__ */ defineNativeView({
  name: tableTag, binary: true,
  props: {
    columnSpec: "string", revision: "integer", selection: "string?", rowHeight: "number?",
    query: "string?", filterColumn: "integer?", filterValue: "string?", focusToken: "integer?",
    header: "boolean?", alternating: "boolean?", revealToken: "integer?", reuse: "boolean?", selectFirst: "boolean?",
  },
  events: { onSelect: "string", onActivate: "string", onCount: "integer" },
});

const encoder = /* @__PURE__ */ new TextEncoder();
const capacity = 62_914_560; // 60 MiB

/** One immutable snapshot, length-prefixed UTF-8. Only a key crosses on selection. */
export function packRows(rows: readonly TableRow[], columns: number) {
  return encode(rows, columns);
}

function encode(rows: readonly TableRow[], columns: number, offsets = new Map<string, number>(), base = 0) {
  if (rows.length > 1_000_000 || !Number.isInteger(columns) || columns < 1 || columns > 64)
    throw RangeError("Expected at most one million rows with 1–64 columns");
  let bytes: Uint8Array<ArrayBuffer> = new Uint8Array(Math.min(capacity, Math.max(128, rows.length * 64)));
  let words = new DataView(bytes.buffer);
  // The high count bit marks an edit list. The following binary64 stores
  // an exact, positive JS safe integer identifying the accepted snapshot.
  let pos = base ? 16 : 8;
  words.setUint32(0, base ? rows.length | 0x8000_0000 : rows.length, true);
  if (base) words.setFloat64(8, base, true);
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
    if (!row.id || typeof row.id !== "string" || offsets.has(row.id)) throw Error("Each table record needs a unique nonempty id");
    // Swift compares String keys by canonical equivalence. Avoid two JS
    // handles for a single native record or a different spelling on remount.
    if (row.id.normalize("NFC") !== row.id) throw Error("Normalize table record ids to NFC");
    offsets.set(row.id, pos);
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

/** Send whole replacement rows against an explicitly acknowledged revision.
 * For manually managed React/Solid properties, mount with packRows first. */
export function packRowEdits(rows: readonly TableRow[], columns: number, baseRevision: number) {
  if (!Number.isSafeInteger(baseRevision) || baseRevision < 1 || !rows.length)
    throw RangeError("Row edits require a positive base revision and at least one row");
  return encode(rows, columns, undefined, baseRevision);
}

// Keep the packed base and a sparse overlay. Editing one row never enumerates
// the table. At remount, compact them into a self-contained snapshot.
class Records {
  readonly offsets = new Map<string, number>();
  private changed = new Map<string, Uint8Array>();
  private total: number;
  bytes: Uint8Array;
  constructor(rows: readonly TableRow[], readonly columns: number) {
    this.bytes = encode(rows, columns, this.offsets);
    this.total = this.bytes.length;
  }
  private record(key: string) {
    const edit = this.changed.get(key);
    if (edit) return edit;
    const start = this.offsets.get(key);
    if (start === undefined) throw Error("Unknown table record " + key);
    const v = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.length);
    let end = start;
    for (let i = 0; i <= this.columns; i++) end += 4 + v.getUint32(end, true);
    return this.bytes.subarray(start, end);
  }
  prepare(rows: readonly TableRow[]) {
    const offsets = new Map<string, number>();
    const data = encode(rows, this.columns, offsets);
    const changes = new Map<string, Uint8Array>();
    let total = this.total;
    for (let i = 0; i < rows.length; i++) {
      const id = rows[i].id, old = this.record(id);
      const next = data.subarray(offsets.get(id), i + 1 < rows.length ? offsets.get(rows[i + 1].id) : data.length);
      if (next.length === old.length && next.every((value, i) => old[i] === value)) continue;
      total += next.length - old.length;
      changes.set(id, next.slice());
    }
    if (total > capacity) throw RangeError("Table snapshot exceeds 60 MiB");
    return { changes, total };
  }
  accept(changes: Map<string, Uint8Array>, total: number) {
    this.total = total;
    for (const [key, data] of changes) this.changed.set(key, data);
  }
  snapshot() {
    if (!this.changed.size) return this.bytes;
    const next = new Uint8Array(this.total);
    next.set(this.bytes.subarray(0, 8));
    let pos = 8;
    for (const key of this.offsets.keys()) {
      const row = this.record(key);
      this.offsets.set(key, pos);
      next.set(row, pos);
      pos += row.length;
    }
    this.bytes = next;
    this.changed.clear();
    return next;
  }
}

type Properties = NativeProps<typeof table>;
export type TableOptions = Omit<Properties, "revision" | "columnSpec" | "data"> & {
  columns: readonly TableColumn[];
  rows?: readonly TableRow[];
};

export class NSTableView extends ModuleView<typeof table> {
  private records: Records;
  private pending = new Map<string, Uint8Array>();
  private base = 0;
  constructor({ columns, rows = [], ...props }: TableOptions) {
    const records = new Records(rows, columns.length);
    super(table, { ...props, columnSpec: describeColumns(columns), revision: 1, data: records.bytes });
    this.records = records;
  }
  replaceRows(rows: readonly TableRow[]) {
    const next = new Records(rows, this.records.columns);
    super.set({ revision: this.props.revision + 1, data: next.bytes });
    this.records = next;
    this.pending.clear();
    this.base = 0;
    return this;
  }
  override set(props: Partial<Omit<Properties, "columnSpec" | "revision" | "data">>) {
    if ("columnSpec" in props || "revision" in props || "data" in props)
      throw Error("Use replaceRows or updateRows to change the dataset");
    return super.set(props);
  }
  protected override prepareMount() {
    this.pending.clear();
    this.base = 0;
    if (this.props.data !== this.records.bytes) super.set({ data: this.records.snapshot() });
  }
  /** Update existing keys. Pass one array for large groups of edits. */
  updateRows(rows: readonly TableRow[]) {
    if (!rows.length) return this;
    const { changes, total } = this.records.prepare(rows);
    if (!changes.size) return this;
    const revision = this.props.revision + 1;
    if (!Number.isSafeInteger(revision)) throw RangeError("Table revision exhausted");
    if (this.submittedData === this.props.data) {
      this.base = this.props.revision;
      this.pending.clear();
    }
    this.records.accept(changes, total);
    // A replacement in the same batch has no accepted base for sparse edits.
    if (!this.base || !this.submittedData) return super.set({ revision, data: this.records.snapshot() });
    for (const [key, row] of changes) this.pending.set(key, row);
    let size = 16;
    for (const row of this.pending.values()) size += row.length;
    if (size > capacity) {
      this.pending.clear();
      this.base = 0;
      return super.set({ revision, data: this.records.snapshot() });
    }
    const data = new Uint8Array(size), words = new DataView(data.buffer);
    words.setUint32(0, 0x8000_0000 | this.pending.size, true);
    words.setUint32(4, this.records.columns, true);
    words.setFloat64(8, this.base, true);
    let pos = 16;
    for (const row of this.pending.values()) { data.set(row, pos); pos += row.length; }
    return super.set({ revision, data });
  }
  reveal(id: string) {
    if (!id) throw Error("Missing record id");
    return this.set({ selection: id, revealToken: (this.props.revealToken ?? 0) + 1 });
  }
  focus() { return this.set({ focusToken: (this.props.focusToken ?? 0) + 1 }); }
}
