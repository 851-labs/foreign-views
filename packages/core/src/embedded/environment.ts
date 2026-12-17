import { UTF8Encoder } from "./utf8";

// Installed by the Swift host before any imports. Only local application
// bundles are supported. No filesystem, FFI or network bindings are added.
export interface ScriptHost {
  protocol: number;
  schema: number;
  capabilities: string;
  // Swift-owned subtrees cannot open, close or take over their host window.
  open?(json: string): string;
  close?(): void;
  uuid?(): string;
  trace?(stats: string): void;
  now(): number;
  timer(id: number, delay: number, repeats: boolean): boolean;
  clear(id: number): void;
  submit(packet: Uint8Array): string;
  send(json: string): void;
  fail(message: string): void;
  log(message: string): void;
}

export interface ScriptScope {
  __foreignHost: ScriptHost;
  __foreignPanel?: {
    update(json: string): void;
    event(id: number, event: number, value: number, second: number, text: string): void;
    fire(id: number): void;
    dispose(): void;
  };
}

export let scope: ScriptScope;
export let host: ScriptHost;
export function report(error: unknown) {
  const message = error instanceof Error ? error.message + "\n" + (error.stack ?? "") : String(error);
  host.fail(message.slice(0,4096));
}

let next = 1;
const callbacks = new Map<number, () => void>();
function timer(repeats: boolean) {
  return (callback: (...args: unknown[]) => void, delay = 0, ...args: unknown[]) => {
    if (typeof callback !== "function") throw TypeError("Expected a timer callback");
    const id = next++;
    const ms = Math.min(2_147_483_647, Math.max(0, Number(delay) || 0));
    if (!host.timer(id, ms, repeats)) throw Error("Cannot schedule another embedded timer");
    callbacks.set(id, () => {
      if (!repeats) callbacks.delete(id);
      callback(...args);
    });
    return id;
  };
}
function clear(id: number) { if (callbacks.delete(id)) host.clear(id); }
export function fire(id: number) { callbacks.get(id)?.(); }
export function clearTimers() { for (const id of callbacks.keys()) clear(id); }
function log(...args: unknown[]) { host.log(args.map(x => String(x)).join(" ")); }

// PagedRows uses a signal to cancel stale requests. A listener registered
// for abort can release native or application work before unmount.
class Cancellation {
  aborted = false;
  reason: unknown;
  onabort?: (event: object) => void;
  private listeners = new Set<(event: object) => void>();
  throwIfAborted() { if (this.aborted) throw this.reason; }
  addEventListener(type: string, listener: (event: object) => void) {
    if (type === "abort" && !this.aborted) this.listeners.add(listener);
  }
  removeEventListener(type: string, listener: (event: object) => void) {
    if (type === "abort") this.listeners.delete(listener);
  }
  abort(reason: unknown = Object.assign(Error("Aborted"), { name: "AbortError" })) {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = reason;
    const event = { type: "abort", target: this };
    this.onabort?.(event);
    for (const listener of this.listeners) listener.call(this, event);
    this.listeners.clear();
  }
}

// Each Swift worker provides its own global object and owns one panel.
export function installEnvironment(target: ScriptScope) {
  const candidate = target.__foreignHost;
  if (candidate && candidate.protocol !== 1) throw Error("Incompatible Foreign Views script host. Rebuild this bundle.");
  scope = target;
  host = candidate;
  if (!host) return;
  return Object.assign(target, {
    TextEncoder: UTF8Encoder,
    ...(host.uuid ? { crypto: { randomUUID: () => host.uuid!() } } : {}),
    performance: { now: () => host.now() },
    queueMicrotask: (callback: () => void) => { Promise.resolve().then(callback).catch(report); },
    setTimeout: timer(false), clearTimeout: clear, setInterval: timer(true), clearInterval: clear,
    setImmediate: (cb: (...args: unknown[]) => void, ...args: unknown[]) => timer(false)(cb, 0, ...args),
    clearImmediate: clear,
    console: { log, warn: log, error: log, info: log, debug: log },
    AbortController: class {
      readonly signal = new Cancellation();
      abort(reason?: unknown) { this.signal.abort(reason); }
    },
  });
}

installEnvironment(globalThis as unknown as ScriptScope);
