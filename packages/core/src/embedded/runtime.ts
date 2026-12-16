import { host } from "./environment";
import type { NativeCapability } from "../modules";
import type { CommitStats } from "../tree";

// The embedding compiler selects this small runtime in place of the Bun
// window functions. Native controls and renderers use the same packages.
const metrics = { commits: 0, bytes: 0, commands: 0, nodes: 0, encodeMs: 0, nativeMs: 0 };
export function record(stats: CommitStats) {
  metrics.commits++;
  metrics.nodes = stats.nodes;
  metrics.bytes += stats.bytes;
  metrics.commands += stats.commands;
  metrics.encodeMs += stats.encodeMs;
  metrics.nativeMs += stats.nativeMs;
}
export function bridgeStats() { return { ...metrics }; }
export function nativeCapabilities(): NativeCapability[] { return JSON.parse(host.capabilities); }
export function launch(): never { throw Error("Swift owns the window. Register one view with embed()."); }
export const openRuntime = launch;
