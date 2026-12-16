import { EventID } from "../schema";
import type { HostTree, CommitStats, Input } from "../tree";
import { changes } from "./changes";
import { detail, findNode, inputFor, page, shortLabel } from "./elements";
import { RequestError, type Bridge, type EventLog, type Info, type Query, type Response, type Sample } from "./protocol";
import type { Bounds, Lifetime, Explanation } from "./protocol";

export interface InspectorHost {
  renderer: string;
  title?: string;
  tree: HostTree;
  dispatch: (events: Input[]) => void;
  geometry?: (target: number | { x: number; y: number }) => { id: number; bounds: Bounds } | undefined;
}

const eventName = new Map<number, string>(Object.entries(EventID).map(([name, id]) => [id, name]));

function append<T>(items: T[], item: T) {
  if (items.length === 250) items.shift();
  items.push(item);
}

export function monitor(host: InspectorHost, actions: boolean, labels: boolean, sources = false) {
  const { tree } = host;
  tree.traceLifetime = true;
  const start = performance.now();
  const now = () => performance.now() - start;
  const bridge: Bridge = { bytes: 0, commands: 0, properties: 0, encodeMs: 0, nativeMs: 0, recent: [] };
  const log: EventLog = { count: 0, dispatchMs: 0, recent: [] };
  const durations: number[] = [];
  let pumps = 0, commits = 0, errors = 0;
  let metal: { atMs: number; id: number; fps: number } | undefined;

  let batchNumber = 0, activeBatch: number | undefined;
  function commit(stats: CommitStats, packet: Uint8Array, lifetime?: Lifetime) {
    bridge.bytes += stats.bytes;
    bridge.commands += stats.commands;
    bridge.properties += stats.properties;
    bridge.encodeMs += stats.encodeMs;
    bridge.nativeMs += stats.nativeMs;
    append(bridge.recent, { ...stats, seq: ++commits, atMs: now(), changes: changes(packet), batch: activeBatch, lifetime });
  }

  function frame(elapsedMs: number) {
    pumps++;
    append(durations, elapsedMs);
  }

  function events(batch: Input[], batchMs: number, before = commits, bytes = 0, sequence = ++batchNumber) {
    const atMs = now();
    log.count += batch.length;
    log.dispatchMs += batchMs;
    for (const input of batch) {
      append(log.recent, {
        id: input.id, event: eventName.get(input.event) ?? "unknown",
        atMs, batchMs, source: input.synthetic ? "inspector" : "native",
        batch: sequence, batchSize: batch.length, bytes, firstCommit: commits > before ? before + 1 : undefined,
        lastCommit: commits > before ? commits : undefined,
      });
      if (input.event === EventID.stats && tree.mounted.get(input.id)?.kind === "metal")
        metal = { atMs, id: input.id, fps: input.number };
    }
  }

  // Attribute synchronous commits to the batch that produced them. Work
  // scheduled by a timer or promise later gets no speculative attribution.
  function dispatch(batch: Input[]) {
    const before = commits, base = bridge.bytes, t = performance.now(), previous = activeBatch;
    const sequence = ++batchNumber;
    activeBatch = sequence;
    try { host.dispatch(batch); }
    finally {
      activeBatch = previous;
      events(batch, performance.now() - t, before, bridge.bytes - base, sequence);
    }
  }

  function explain(batch = log.recent.at(-1)?.batch): Explanation {
    if (batch === undefined || !Number.isSafeInteger(batch) || batch <= 0) throw new RequestError("Expected a recent input batch");
    const events = log.recent.filter(e => e.batch === batch);
    if (!events.length) throw new RequestError("Input batch is unavailable");
    const matching = bridge.recent.filter(c => c.batch === batch);
    const first = events[0];
    return { batch, events, commits: matching, bytes: first.bytes ?? 0,
      truncated: first.batchSize !== events.length || first.firstCommit !== matching[0]?.seq ||
        first.lastCommit !== matching.at(-1)?.seq };
  }

  function info(): Info {
    return {
      pid: process.pid, renderer: host.renderer, uptimeMs: now(), nodes: tree.mounted.size - 1,
      title: labels ? shortLabel(host.title) : undefined, commits, actions, labels, sources, errors,
    };
  }

  function frames(limit: number): Sample {
    const sorted = durations.toSorted((a, b) => a - b);
    const fresh = metal && now() - metal.atMs < 3000 && tree.mounted.has(metal.id) ? metal : undefined;
    return {
      pumps, pumpMs: sorted.reduce((a, b) => a + b, 0) / (sorted.length || 1),
      p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0, maxMs: sorted.at(-1) ?? 0,
      recent: durations.slice(-limit), fps: fresh?.fps, metalId: fresh?.id,
    };
  }

  function query(raw: unknown): Response<Query> {
    if (!raw || typeof raw !== "object") throw new RequestError("Expected a command");
    const q = raw as Query;
    const limit = "limit" in q && q.limit !== undefined ? q.limit : q.cmd === "tree" ? 100 : 25;
    if (!Number.isInteger(limit) || limit < 1 || limit > 250) throw new RequestError("Expected limit 1–250");
    const recentCommits = () => ({ ...bridge, recent: bridge.recent.slice(-limit) });
    const recentEvents = () => ({ ...log, recent: log.recent.slice(-limit) });
    switch (q.cmd) {
      case "info": return info();
      case "tree": {
        const point = typeof q.search === "string" && q.search.length <= 100 &&
          /^@(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)$/.exec(q.search.trim());
        if (point) {
          const hit = host.geometry?.({ x: Number(point[1]), y: Number(point[2]) });
          if (!hit || hit.id === 0) return { nodes: [], total: 0 };
          return page(tree, labels, limit, q.offset ?? 0, q.kind, "#" + hit.id);
        }
        return page(tree, labels, limit, q.offset ?? 0, q.kind, q.search);
      }
      case "node": {
        const node = findNode(tree, q.id);
        return { ...detail(node, labels, sources), bounds: host.geometry?.(node.id)?.bounds };
      }
      case "hit": {
        if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) throw new RequestError("Expected a point in the window");
        const found = host.geometry?.({ x: q.x, y: q.y });
        if (!found) throw new RequestError("No measured view at this point");
        return { ...detail(findNode(tree, found.id), labels, sources), bounds: found.bounds };
      }
      case "explain": return explain(q.batch);
      case "bridge": return recentCommits();
      case "frames": return frames(limit);
      case "events": return recentEvents();
      case "watch": return { info: info(), bridge: recentCommits(), frames: frames(limit), events: recentEvents() };
      case "press": case "submit": case "text": case "slider": case "toggle": {
        if (!actions) throw new RequestError("Read only. Launch the app with FOREIGN_VIEWS_INSPECT_ACTIONS=1");
        if (tree.changed.size || tree.structural.size) throw new RequestError("Pending host edits");
        const batch = [inputFor(findNode(tree, q.id), q.cmd, q.value)];
        try { dispatch(batch); }
        catch { errors++; throw new RequestError("Action handler failed"); }
        return { ok: true };
      }
      default: throw new RequestError("Unknown inspector command");
    }
  }

  return { commit, frame, events, dispatch, error() { errors++; }, query };
}
