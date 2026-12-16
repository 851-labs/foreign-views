import { ModuleView, defineNativeView, type NativeProps } from "@foreign-views/core";
import { describeColumns, packRows, type TableColumn, type TableRow } from "./table";
import { pagedTableTag } from "./tags/paged-table";

/** A page request is a range, never a per-cell or per-pixel event. */
export const pagedTable = /* @__PURE__ */ defineNativeView({
  name: pagedTableTag, binary: true,
  props: {
    columnSpec: "string", total: "integer", pageSize: "integer", revision: "integer",
    pageStart: "integer?", pageToken: "integer?", failed: "boolean?",
    header: "boolean?", alternating: "boolean?", rowHeight: "number?",
    targetRow: "integer?", revealToken: "integer?", focusToken: "integer?", retryToken: "integer?",
  },
  events: { onRequest: "integer", onSelect: "string", onActivate: "string" },
});

export type PageRequest = { start: number; count: number; signal: AbortSignal };
export type PageReader = (request: PageRequest) => readonly TableRow[] | Promise<readonly TableRow[]>;
export type PageOptions = {
  columns: readonly TableColumn[];
  total: number;
  pageSize?: number;
  read: PageReader;
  onError?: (error: unknown, request: PageRequest) => void;
};

type Properties = NativeProps<typeof pagedTable>;
type Snapshot = Pick<Properties, "columnSpec" | "total" | "pageSize" | "revision" | "onRequest" |
  "data" | "pageStart" | "pageToken" | "failed">;
type Appearance = Omit<Properties, keyof Snapshot>;

function validate(total: number, pageSize: number) {
  if (!Number.isInteger(total) || total < 0 || total > 1_000_000) throw RangeError("Expected 0–1,000,000 rows");
  if (!Number.isInteger(pageSize) || pageSize < 128 || pageSize > 1024)
    throw RangeError("A page must hold 128–1,024 rows");
}

/** A single table's data source. Bind get and subscribe to an external store
 * in JSX or pass this object to PagedTableView. Only one read can be current. */
export class PagedRows {
  private snapshot: Readonly<Snapshot>;
  private readonly columns: number;
  private readonly listeners = new Set<() => void>();
  private pending?: AbortController;
  private token = 0;
  private read: PageReader;
  private readonly onError?: PageOptions["onError"];

  constructor({ columns, total, pageSize = 256, read, onError }: PageOptions) {
    validate(total, pageSize);
    this.columns = columns.length;
    this.read = read;
    this.onError = onError;
    this.snapshot = Object.freeze({ columnSpec: describeColumns(columns), total, pageSize, revision: 1,
      onRequest: (start: number) => this.request(start) });
  }

  get = () => this.snapshot;
  subscribe = (changed: () => void) => {
    this.listeners.add(changed);
    return () => {
      if (this.listeners.delete(changed) && !this.listeners.size) {
        this.cancel();
        this.snapshot = this.empty();
      }
    };
  };

  private empty() {
    return Object.freeze({ ...this.snapshot, pageStart: undefined, pageToken: undefined, failed: undefined, data: undefined });
  }
  private publish(next: Snapshot) {
    this.snapshot = Object.freeze(next);
    for (const listener of this.listeners) listener();
  }
  private cancel() {
    const current = this.pending;
    this.pending = undefined;
    current?.abort();
  }

  /** Reset the native cache and cancel work from the previous generation. */
  reload(total = this.snapshot.total, read = this.read) {
    validate(total, this.snapshot.pageSize);
    const revision = this.snapshot.revision + 1;
    if (!Number.isSafeInteger(revision)) throw RangeError("Table revision exhausted");
    this.cancel();
    this.read = read;
    this.publish({ ...this.empty(), total, revision });
  }

  private async request(start: number) {
    const { total, pageSize, revision } = this.snapshot;
    if (start === -1) { this.cancel(); return; }
    if (!this.listeners.size || !Number.isSafeInteger(start) || start < 0 || start >= total || start % pageSize) return;
    this.cancel();
    const job = this.pending = new AbortController();
    const current = () => this.pending === job && revision === this.snapshot.revision;
    const count = Math.min(pageSize, total - start);
    const request = { start, count, signal: job.signal };
    let data: Uint8Array;
    try {
      const rows = await this.read(request);
      if (!current()) return;
      if (!Array.isArray(rows) || rows.length !== count) throw Error("Expected " + count + " rows at " + start);
      data = packRows(rows, this.columns);
      if (data.length > 4 * 1024 * 1024) throw RangeError("Page exceeds 4 MiB");
    } catch (error) {
      if (!current()) return;
      this.pending = undefined;
      this.publish({ ...this.snapshot, data: undefined, failed: true, pageStart: start, pageToken: ++this.token });
      this.onError?.(error, request);
      return;
    }
    if (!current()) return;
    this.pending = undefined;
    this.publish({ ...this.snapshot, data, failed: undefined, pageStart: start, pageToken: ++this.token });
  }
}

export class PagedTableView extends ModuleView<typeof pagedTable> {
  private unsubscribe?: () => void;
  constructor(readonly source: PagedRows, options: Appearance = {}) {
    super(pagedTable, { ...options, ...source.get() });
  }
  protected override prepareMount() {
    super.set(this.source.get());
    this.unsubscribe = this.source.subscribe(() => super.set(this.source.get()));
  }
  protected override didDetach() {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    super.set(this.source.get());
  }
  override set(patch: Partial<Appearance>) {
    for (const key of ["columnSpec","total","pageSize","revision","onRequest","data","pageStart","pageToken","failed"])
      if (key in patch) throw Error("Use PagedRows.reload to change the data source");
    return super.set(patch);
  }
  reveal(row: number) {
    if (!Number.isInteger(row) || row < 0 || row >= this.props.total) throw RangeError("Row outside the table");
    return this.set({ targetRow: row, revealToken: (this.props.revealToken ?? 0) + 1 });
  }
  focus() { return this.set({ focusToken: (this.props.focusToken ?? 0) + 1 }); }
  retry() { return this.set({ retryToken: (this.props.retryToken ?? 0) + 1 }); }
}
