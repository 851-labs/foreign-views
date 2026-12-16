import { checkedValue, isField, validateRecords, type EventType, type Records, type Value } from "./records";
import { EventID } from "./schema";
import type { Input, Submit } from "./tree";
import { Packet } from "./wire";

export interface NativeServiceDefinition {
  readonly name: string;
  readonly contract: string;
  readonly methods: Readonly<Record<string, { input: EventType; output: EventType }>>;
  readonly records?: Records;
}

export type ServiceOptions = { signal?: AbortSignal; timeoutMs?: number };

type Arguments<T, D> = T extends "void" ? [options?: ServiceOptions] : [input: Value<T, D>, options?: ServiceOptions];

export type NativeService<D extends NativeServiceDefinition> = Readonly<D> & {
  readonly [K in keyof D["methods"]]: (...args: Arguments<D["methods"][K]["input"], D>) =>
    Promise<Value<D["methods"][K]["output"], D>>;
};

export class NativeServiceError extends Error {
  override readonly name = "NativeServiceError";
  constructor(readonly code: string, message: string) { super(message); }
}

// The compiled Swift adapter has a matching switch. Keep request and reply
// validation identical to the view and command codecs.
const reserved = new Set(["name", "methods", "contract", "records", "then", "constructor", "prototype",
  "self", "toJSON", "toString", "valueOf", "init", "deinit", "subscript"]);
export function serviceShape<T extends Omit<NativeServiceDefinition, "contract">>(spec: T) {
  if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,119}@[1-9][0-9]{0,5}$/.test(spec.name))
    throw TypeError("Expected a versioned service name");
  const records = spec.records === undefined ? undefined : validateRecords(spec.records);
  const entries = Object.entries(spec.methods);
  if (!entries.length || entries.length > 64) throw RangeError("Expected 1–64 service methods");
  const methods: Record<string, { input: EventType; output: EventType }> = {};
  for (const [name, m] of entries) {
    if (!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(name) || reserved.has(name) ||
        !isField(records, m.input, false) || !isField(records, m.output, false))
      throw TypeError("Invalid service method " + name);
    methods[name] = Object.freeze({ input: m.input, output: m.output });
  }
  return { name: spec.name, methods: Object.freeze(methods), ...(records && { records }) };
}

/** A Bun worker owns one window. Each Swift panel has a private VM.
 * A generated module can be imported before either host opens. */
let current: ServiceChannel | undefined;

export function defineNativeService<const D extends NativeServiceDefinition>(definition: D): NativeService<D> {
  const { contract } = definition;
  if (!/^[0-9a-f]{32}$/.test(contract)) throw TypeError("Invalid service interface fingerprint");
  const spec = serviceShape(definition);
  const client: Record<string, unknown> = { ...spec, contract };
  for (const [name, { input, output }] of Object.entries(spec.methods)) {
    client[name] = async (...args: unknown[]) => {
      const empty = input === "void";
      const options = (args[empty ? 0 : 1] ?? {}) as ServiceOptions;
      if (args.length > (empty ? 1 : 2) || typeof options !== "object" ||
          Object.keys(options).some(k => k !== "signal" && k !== "timeoutMs"))
        throw TypeError("Expected service options with signal or timeoutMs");
      const { signal, timeoutMs } = options;
      if (timeoutMs !== undefined && (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647))
        throw RangeError("Expected a positive service timeout in milliseconds");
      if (signal && (typeof signal.addEventListener !== "function" || typeof signal.removeEventListener !== "function"))
        throw TypeError("Expected an AbortSignal");
      if (signal?.aborted) throw signal.reason;
      const value = checkedValue(spec.records, input, empty ? undefined : args[0], name);
      const payload = JSON.stringify({ name, value });
      // The imperative builder runs immediately before openRuntime. Let it
      // finish the synchronous mount without waiting on a native round trip.
      if (!current) await Promise.resolve();
      if (!current) throw new NativeServiceError("unavailable", "Open a window or embedded panel before calling " + spec.name);
      const reply = await current.request({ name: spec.name, contract, payload }, { signal, timeoutMs });
      return checkedValue(spec.records, output, reply, name + " reply");
    };
  }
  return Object.freeze(client) as NativeService<D>;
}

type Reply = { complete(value: unknown): void; fail(error: unknown): void };

export class ServiceChannel {
  private pending = new Map<number, Reply>();
  private next = 1;
  private closed = false;
  constructor(private readonly submit: Submit) {}

  request(packet: { name: string; contract: string; payload: string }, { signal, timeoutMs }: ServiceOptions) {
    return new Promise<unknown>((resolve, reject) => {
      if (this.closed) throw new NativeServiceError("closed", "Native host closed");
      if (signal?.aborted) throw signal.reason;
      if (this.pending.size >= 64 || this.next > 0xffff_ffff)
        throw new NativeServiceError("busy", "Too many outstanding service calls");
      const id = this.next;
      const wire = new Packet();
      wire.service(id, packet);
      this.next++;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const remove = () => {
        if (!this.pending.delete(id)) return false;
        if (timer !== undefined) clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        return true;
      };
      const cancel = (error: unknown) => {
        if (!remove()) return;
        reject(error);
        try {
          const wire = new Packet();
          wire.service(id);
          this.submit(wire.finish());
        } catch { /* The host may already have closed. */ }
      };
      const abort = () => cancel(signal?.reason);
      this.pending.set(id, {
        complete(value) { if (remove()) resolve(value); },
        fail(error) { if (remove()) reject(error); },
      });
      try {
        signal?.addEventListener("abort", abort, { once: true });
        if (timeoutMs !== undefined) timer = setTimeout(() =>
          cancel(new NativeServiceError("timeout", "Service call timed out")), timeoutMs);
        this.submit(wire.finish());
      } catch (error) {
        if (remove()) reject(error);
      }
    });
  }

  /** Consume replies before any renderer sees an event. */
  receive(event: Input) {
    if (event.event !== EventID.serviceReply || event.id !== 0) return false;
    const reply = this.pending.get(event.number);
    if (reply) {
      try {
        const value = JSON.parse(event.text);
        if (event.second === 0) reply.complete(value);
        else if (event.second === 1 && typeof value?.code === "string" && typeof value.message === "string")
          reply.fail(new NativeServiceError(value.code, value.message));
        else throw Error("Malformed native service reply");
      } catch (error) { reply.fail(error); }
    }
    return true;
  }

  close() {
    this.closed = true;
    if (current === this) current = undefined;
    for (const reply of this.pending.values()) reply.fail(new NativeServiceError("closed", "Native host closed"));
  }
}

export function openServices(submit: Submit) {
  if (current) throw Error("A native service host is already open in this context");
  return current = new ServiceChannel(submit);
}
