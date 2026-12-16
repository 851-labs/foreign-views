import { useEffect, useRef, useState } from "react";
import { listInspectors, request, type Info } from "@foreign-views/core/inspect/client";

export const pageSize = 160;
export const client = {
  discover: async () => (await listInspectors()).filter(info => info.pid !== process.pid),
  watch: (pid: number) => request(pid, { cmd: "watch", limit: 24 }),
  tree: (pid: number, offset: number, search: string) =>
    request(pid, { cmd: "tree", offset, search, limit: pageSize }),
  node: (pid: number, id: number) => request(pid, { cmd: "node", id }),
};
export type Client = typeof client;
export type Refresh = { paused: boolean; revision: string | number };

type Reading<T> = { key: string; value?: T; failed?: boolean };

/** Each request owns a single timer. An old process, page or selection can
 * never overwrite a newer one. Keep the current value during a refresh. */
export function useReading<T>(key: string, load: () => Promise<T>, refresh: Refresh, interval?: number) {
  const [reading, setReading] = useState<Reading<T>>();
  const paused = useRef(refresh.paused);
  paused.current = refresh.paused;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read(automatic: boolean) {
      if (automatic && paused.current) return;
      const result = await load().then(value => ({ key, value }), () => ({ key, failed: true }));
      if (!active || (automatic && paused.current)) return;
      setReading(result);
      if (interval && !paused.current) timer = setTimeout(() => read(true), interval);
    }
    void read(false);
    return () => { active = false; clearTimeout(timer); };
  }, [key, refresh.revision, interval]);
  return reading?.key === key ? reading : undefined;
}

export function nameOf(info: Info) {
  const renderer = info.renderer.charAt(0).toUpperCase() + info.renderer.slice(1);
  const subtitle = info.title?.endsWith("· " + renderer) ? undefined : renderer;
  return [info.title, subtitle, "PID " + info.pid].filter(Boolean).join("   ·   ");
}

const names: Record<string, string> = {
  root: "Root", hstack: "HStack", vstack: "VStack", zstack: "ZStack",
  web: "WebView", metal: "MetalView", field: "TextField", mesh: "MeshGradient",
  gradient: "LinearGradient", scroll: "ScrollView",
};
export function kindName(kind: string) {
  return names[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1);
}

export function duration(ms: number) {
  if (!ms) return "0 ms";
  if (ms < 0.001) return Math.round(ms * 1e6) + " ns";
  if (ms < 1) return +(ms * 1000).toFixed(1) + " µs";
  return +ms.toFixed(2) + " ms";
}
export function bytes(n: number) {
  if (n < 1e3) return n + " B";
  if (n < 1e6) return +(n / 1e3).toFixed(1) + " kB";
  return +(n / 1e6).toFixed(2) + " MB";
}
export function time(ms: number) {
  const part = (n: number, digits = 2) => Math.floor(n).toString().padStart(digits, "0");
  const hours = ms >= 3600000 ? part(ms / 3600000) + ":" : "";
  return hours + part(ms / 60000 % 60) + ":" + part(ms / 1000 % 60) + "." + part(ms % 1000, 3);
}

export function swatch(name: string, value: unknown) {
  if (["color", "background", "border", "tint"].includes(name) && typeof value === "number" &&
      Number.isInteger(value) && value >= 0 && value <= 0xffffff) return value;
}
