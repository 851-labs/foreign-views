import { clearTimers, installEnvironment, scope, type ScriptHost, type ScriptScope } from "../src/embedded/environment";
import type { NativeCapability } from "../src/modules";
import { version } from "../src/schema";

// Swift's ScriptWorker installs these methods before the entry script runs.
// Capture a copy of each packet because the encoder reuses its backing store.
function panelHost() {
  const capabilities: NativeCapability[] = [];
  const errors: string[] = [], logs: string[] = [], messages: unknown[] = [];
  const packets: Uint8Array[] = [];
  const timers = new Map<number, { delay: number; repeats: boolean }>();
  const native: ScriptHost = {
    protocol: 1, schema: version,
    get capabilities() { return JSON.stringify(capabilities); },
    now: () => 123.5,
    uuid: () => "00000000-0000-4000-8000-000000000001",
    timer(id, delay, repeats) {
      if (timers.has(id) || timers.size >= 2048) return false;
      timers.set(id, { delay, repeats });
      return true;
    },
    clear(id) { timers.delete(id); },
    submit(packet) { packets.push(packet.slice()); return ""; },
    send(json) { messages.push(JSON.parse(json)); },
    fail(error) { errors.push(error); },
    log(message) { logs.push(message); },
  };
  const context = installEnvironment({ __foreignHost: native })!;
  function panel() {
    if (!context.__foreignPanel) throw Error("Register a panel first");
    return context.__foreignPanel;
  }
  return {
    context, native, capabilities, errors, logs, messages, packets, timers,
    update(input: unknown) { panel().update(JSON.stringify(input)); },
    event(id: number, event: number, value = 0, second = 0, text = "") {
      panel().event(id, event, value, second, text);
    },
    fire(id: number) {
      if (!timers.get(id)?.repeats) timers.delete(id);
      panel().fire(id);
    },
    dispose() { context.__foreignPanel?.dispose(); },
  };
}

// The service channel and renderer root each have one owner per script.
// Restore the original scope even when teardown or an assertion fails.
export async function withPanelHost(run: (host: ReturnType<typeof panelHost>) => void | Promise<void>) {
  const original: ScriptScope = scope;
  const host = panelHost();
  try { await run(host); }
  finally {
    try { host.dispose(); }
    finally {
      clearTimers();
      installEnvironment(original);
    }
  }
}
