import type { FolioIndex, FolioIndexMatch, ReaderBook, ReaderPosition } from "./foreign-views.generated";

type Index = Pick<typeof FolioIndex, "search" | "thumbnails">;
export type Saved = { page: number; bookmarks: number[]; query: string; onlySaved: boolean };
export const empty = (): Saved => ({ page: 0, bookmarks: [], query: "", onlySaved: false });
const group = 6;

export class Library {
  book?: ReaderBook;
  position?: ReaderPosition;
  status = "";
  finding = false;
  offset = 0;
  results?: readonly FolioIndexMatch[];
  previews = new Map<number, string>();
  private pending?: AbortController;
  private images?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  private requested = "";

  constructor(readonly state: Saved, private index: Index, private draw: () => void) {}

  get total() { return this.book?.titles.length ?? 0; }
  get query() { return this.state.query.trim(); }
  get filtered() {
    if (this.query && !this.finding && !this.results) return [];
    const indices = this.results?.map(hit => hit.index) ?? Array.from({length:this.total}, (_, i) => i);
    return this.state.onlySaved ? indices.filter(i => this.state.bookmarks.includes(i)) : indices;
  }
  get visible() { return this.filtered.slice(this.offset, this.offset + group); }
  get previousGroup() { return this.offset > 0; }
  get nextGroup() { return this.offset + group < this.filtered.length; }
  get marked() { return this.state.bookmarks.includes(this.state.page); }

  load(book: ReaderBook) {
    this.dispose();
    if (this.book || !book.sample) Object.assign(this.state, empty());
    this.book = book;
    this.status = "";
    this.position = undefined;
    this.results = undefined;
    this.previews.clear();
    this.state.page = Math.min(this.total - 1, Math.max(0, this.state.page));
    this.find(this.state.query, 0);
  }

  move(position: ReaderPosition) {
    if (position.book !== this.book?.id || position.index < 0 || position.index >= this.total) return;
    const changed = this.state.page !== position.index;
    this.position = position;
    this.state.page = position.index;
    if (changed) { this.status = ""; this.followPage(); }
    this.draw();
  }

  private followPage() {
    const at = this.filtered.indexOf(this.state.page);
    if (at >= 0) this.offset = Math.floor(at / group) * group;
    else if (this.offset >= this.filtered.length) this.offset = 0;
  }

  flipGroup(direction: -1 | 1) {
    if (direction === 1 ? this.nextGroup : this.previousGroup) {
      this.offset += group * direction;
      this.draw();
    }
  }

  toggleFilter() {
    this.state.onlySaved = !this.state.onlySaved;
    this.offset = 0;
    this.followPage();
    this.draw();
  }

  bookmark() {
    if (!this.book) return;
    this.state.bookmarks = this.marked ? this.state.bookmarks.filter(i => i !== this.state.page) :
      [...this.state.bookmarks, this.state.page];
    this.followPage();
    this.draw();
  }

  submit(text: string, show: (index: number) => void) {
    if (text !== this.state.query || this.finding) {
      this.find(text, 0, show);
      return;
    }
    const pages = this.filtered;
    if (this.query && pages.length) show(pages[(pages.indexOf(this.state.page) + 1) % pages.length]);
  }

  find(text: string, delay = 120, advance?: (index: number) => void) {
    clearTimeout(this.timer);
    this.pending?.abort();
    this.state.query = text;
    const term = this.query, book = this.book;
    this.status = "";
    // Keep the current six rows mounted during debounce and service latency.
    this.finding = !!term && !!book;
    if (term && new TextEncoder().encode(term).length > 512) {
      this.finding = false;
      this.status = "Use a shorter search term";
    }
    if (!this.finding) {
      this.results = undefined;
      this.offset = 0;
      this.followPage();
    }
    this.draw();
    if (!book || !this.finding) return;
    const owner = this.pending = new AbortController();
    this.timer = setTimeout(async () => {
      try {
        const hits = await this.index.search({book:book.id, text:term}, { signal: owner.signal, timeoutMs: 12000 });
        if (owner.signal.aborted) return;
        this.results = hits;
        this.followPage();
      } catch {
        if (owner.signal.aborted) return;
        this.results = undefined;
        this.status = "Search unavailable";
      }
      this.finding = false;
      this.draw();
      if (advance && this.filtered.length) advance(this.filtered[0]);
    }, delay);
  }

  loadVisiblePreviews() {
    const book = this.book;
    if (!book) return;
    const missing = this.visible.filter(i => !this.previews.has(i));
    const requested = missing.join();
    if (requested === this.requested) return;
    this.requested = requested;
    this.images?.abort();
    if (!missing.length) return;
    const owner = this.images = new AbortController();
    void this.index.thumbnails({ book: book.id, indices: missing }, { signal: owner.signal, timeoutMs: 15000 })
      .then(pages => {
        if (owner.signal.aborted) return;
        if (pages.length !== missing.length || pages.some((p, i) => p.index !== missing[i] || !p.preview)) {
          this.status = "Previews unavailable";
          this.draw();
          return;
        }
        for (const page of pages) this.previews.set(page.index, page.preview);
        const visible = new Set(this.visible);
        for (const id of this.previews.keys()) {
          if (this.previews.size <= 24) break;
          if (!visible.has(id)) this.previews.delete(id);
        }
        this.requested = "";
        this.draw();
      }, () => {
        if (!owner.signal.aborted) { this.status = "Previews unavailable"; this.draw(); }
      });
  }

  dispose() {
    clearTimeout(this.timer);
    this.pending?.abort();
    this.images?.abort();
    this.requested = "";
  }
}
