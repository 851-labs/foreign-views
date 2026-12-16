export interface Info {
  pid: number; renderer: string; title?: string; uptimeMs: number; nodes: number;
  commits: number; actions: boolean; labels: boolean; errors: number;
}
export interface Change { id: number; op: "create" | "patch" | "splice"; keys: string[] }
export interface Commit {
  seq: number; atMs: number; commands: number; properties: number; bytes: number;
  nodes: number; encodeMs: number; nativeMs: number; changes: Change[];
}
export interface Bridge {
  bytes: number; commands: number; properties: number;
  encodeMs: number; nativeMs: number; recent: Commit[];
}
export interface Sample {
  pumps: number; pumpMs: number; p95Ms: number; maxMs: number;
  fps?: number; metalId?: number; recent: number[];
}
export interface InputEvent {
  id: number; atMs: number; event: string; source: "native" | "inspector"; batchMs: number;
}
export interface EventLog { count: number; dispatchMs: number; recent: InputEvent[] }
export interface Dashboard { info: Info; bridge: Bridge; frames: Sample; events: EventLog }
export interface Row {
  id: number; kind: string; depth: number; parent: number | null; children: number;
  label?: string; actions: string[]; disabled: boolean; hidden: boolean;
}
export interface Detail extends Row { props: Record<string, string | number | boolean> }
export interface Page { nodes: Row[]; total: number }
export type Action = "press" | "text" | "submit" | "slider" | "toggle";
export type Query =
  | { cmd: "info" | "watch" | "bridge" | "frames" | "events"; limit?: number }
  | { cmd: "tree"; offset?: number; limit?: number; kind?: string; search?: string }
  | { cmd: "node"; id: number }
  | { cmd: Action; id: number; value?: string | number | boolean };
type Responses = {
  info: Info; watch: Dashboard; bridge: Bridge; frames: Sample; events: EventLog; tree: Page; node: Detail;
} & Record<Action, { ok: true }>;
export type Response<Q extends Query> = Responses[Q["cmd"]];

export const maxRequest = 16 * 1024;
export const maxResponse = 2 * 1024 * 1024;
export class RequestError extends Error {}
