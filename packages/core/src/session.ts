// One app runs in one Bun worker. Only the dev runner creates a session.
// Live slots point to committed values. A reload takes a temporary snapshot
// before disposal so replacement components can read the previous values.
type Read = () => unknown;
type Snapshot = Map<string, { value: unknown }>;
interface Session {
  live: Map<string, Set<Read>>;
  snapshot?: Snapshot;
}
let current: Session | undefined;

export function startHotSession() {
  if (process.env.NODE_ENV === "production" || import.meta.dir.startsWith("/$bunfs/")) return () => {};
  if (current) throw Error("A Foreign Views hot session is already running in this worker");
  const session: Session = { live: new Map() };
  current = session;
  return () => {
    session.live.clear();
    session.snapshot = undefined;
    if (current === session) current = undefined;
  };
}

/** Scope this to synchronous refresh application, never compilation or I/O. */
export function withHotReload<T>(apply: () => T): T {
  const session = current;
  if (!session || session.snapshot) return apply();
  const snapshot: Snapshot = new Map();
  for (const [id, readers] of session.live) {
    // Ambiguous keys must not transfer one row's state to another row.
    if (readers.size !== 1) continue;
    const [read] = readers;
    snapshot.set(id, { value: read() });
  }
  session.snapshot = snapshot;
  try { return apply(); }
  finally { session.snapshot = undefined; }
}

/** @internal A renderer registers a reader for the lifetime of its mounted owner. */
export function hotSlot<T>(renderer: string, key: string, version: number) {
  const session = current;
  if (!session) return;
  if (typeof key !== "string" || !key.trim()) throw TypeError("A hot state key cannot be empty");
  if (!Number.isSafeInteger(version) || version < 1) throw RangeError("Expected a positive hot state version");
  const id = JSON.stringify([renderer, key, version]);
  return {
    id,
    saved: session.snapshot?.get(id) as { value: T } | undefined,
    track(read: () => T) {
      let readers = session.live.get(id);
      if (!readers) session.live.set(id, readers = new Set());
      readers.add(read);
      return () => {
        if (readers.delete(read) && !readers.size) session.live.delete(id);
      };
    },
  };
}
