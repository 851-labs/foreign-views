import { expect, test } from "bun:test";
import {
  defineNativeService, EventID, NativeServiceError, requireNativeViews, supportsNativeService,
  type NativeRecord, version,
} from "@foreign-views/core";
import { openServices } from "../src/services";

const spec = {
  name: "sample.index@1", contract: "a".repeat(32),
  records: { Query: { q:"string", limit:"integer?" }, Match: { page:"integer", title:"string" } },
  methods: { search: {input:"Query", output:"Match[]"}, ready: {input:"void", output:"boolean"},
    record: {input:"integer", output:"void"} },
} as const;
const index = defineNativeService(spec);
type Match = NativeRecord<typeof index, "Match">;

function open() {
  const packets: Uint8Array[] = [];
  const host = openServices(b => packets.push(b.slice()));
  const reply = (number: number, value: unknown, second = 0) =>
    host.receive({ id:0, event:EventID.serviceReply, number, second, text:JSON.stringify(value) });
  const read = (position: number) => {
    const bytes = packets[position];
    const reader = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(reader.getUint32(0,true)).toBe(version);
    expect(reader.getUint32(4,true)).toBe(1);
    const op = reader.getUint8(8), id = reader.getUint32(9,true);
    let start = 13;
    function text() {
      const length = reader.getUint32(start, true);
      start += length + 4;
      return new TextDecoder().decode(bytes.subarray(start-length, start));
    }
    if (op === 6) { expect(bytes.length).toBe(13); return { op,id }; }
    expect(text()).toBe(spec.name);
    expect(text()).toBe(spec.contract);
    const payload = JSON.parse(text());
    expect(start).toBe(bytes.length);
    return { op, id, payload };
  };
  return { host, packets, read, reply };
}

test("service calls are independent of view commits, keep a snapshot and complete in reply order", async () => {
  const { host, packets, read, reply } = open();
  try {
    const query = { q: "Sø ✦", limit: 3 };
    const a: Promise<readonly Match[]> = index.search(query), b = index.ready(), c = index.record(5);
    query.q = "overwritten";
    expect(packets.length).toBe(3);
    expect(read(0)).toEqual({ op:5, id:1, payload:{ name:"search", value:{q:"Sø ✦", limit:3} } });
    expect(read(1)).toEqual({ op:5, id:2, payload:{ name:"ready" } });
    expect(read(2)).toEqual({ op:5, id:3, payload:{ name:"record", value:5 } });
    expect(host.receive({id:1, number:1, event:EventID.press, text:""})).toBe(false);
    expect(reply(2, true)).toBe(true);
    expect(await b).toBe(true);
    reply(3, null);
    expect(await c).toBeUndefined();
    reply(1, [{page:4, title:"One"}]);
    reply(1, []);
    expect(await a).toEqual([{page:4, title:"One"}]);
  } finally { host.close(); }
});

test("a request started by the imperative builder can finish after the synchronous mount", async () => {
  const ready = index.ready();
  const { host, packets, reply } = open();
  try {
    await Promise.resolve();
    expect(packets.length).toBe(1);
    reply(1, false);
    expect(await ready).toBe(false);
  } finally { host.close(); }
  await expect(index.ready()).rejects.toMatchObject({code:"unavailable"});
});

test("late replies, duplicate aborts and a closing surface cannot target the next promise", async () => {
  const { host, packets, read, reply } = open();
  try {
    const controller = new AbortController();
    const call = index.ready({signal:controller.signal});
    controller.abort();
    await expect(call).rejects.toMatchObject({name:"AbortError"});
    controller.abort();
    await expect(index.ready({signal:controller.signal})).rejects.toMatchObject({name:"AbortError"});
    expect(packets.length).toBe(2);
    expect(read(1)).toEqual({ op:6, id:1 });
    const pending = index.search({q:"B"});
    reply(1, true);
    reply(2, { code:"noIndex", message:"Try again" }, 1);
    await expect(pending).rejects.toMatchObject({ name:"NativeServiceError", code:"noIndex", message:"Try again" });
    await expect(index.ready({timeoutMs:3})).rejects.toMatchObject({code:"timeout"});
    expect(read(4)).toEqual({ op:6, id:3 });
    const last = index.ready();
    host.close();
    reply(4,true);
    await expect(last).rejects.toMatchObject({code:"closed"});
  } finally { host.close(); }
});

test("service bounds, incompatible descriptors and malformed replies fail locally", async () => {
  const { host, packets, reply } = open();
  try {
    const present = {kind:"service" as const, name:spec.name, contract:spec.contract, children:false};
    requireNativeViews([index], [present]);
    expect(supportsNativeService(index, [{...present,kind:"controller"}])).toBe(false);
    expect(() => requireNativeViews([index], [{ ...present, contract:"bad" }])).toThrow("service");
    await expect(index.ready({timeoutMs:0})).rejects.toThrow("timeout");
    // @ts-expect-error An AbortController is not itself an AbortSignal.
    await expect(index.ready({ signal: new AbortController() })).rejects.toThrow("Expected an AbortSignal");
    await expect(index.search({q:"🌲".repeat(65536)})).rejects.toThrow("256 KiB");
    await expect(index.search({q:"X", limit:0.5})).rejects.toThrow("integer");
    // @ts-expect-error Missing the required query.
    await expect(index.search({})).rejects.toThrow("string");
    // @ts-expect-error The method has no argument.
    await expect(index.ready("unexpected")).rejects.toThrow("options");
    expect(packets).toHaveLength(0);
    const bad = index.search({q:"X"});
    reply(1,[{title:"X",page:0.5}]);
    await expect(bad).rejects.toThrow("integer");
    const outstanding = Array.from({length:64}, () => index.ready());
    await expect(index.ready()).rejects.toBeInstanceOf(NativeServiceError);
    host.close();
    expect((await Promise.allSettled(outstanding)).every(x => x.status === "rejected")).toBe(true);
  } finally { host.close(); }
});

test("malformed service errors reject only their request and cannot be replaced by a late success", async () => {
  const { host, reply } = open();
  try {
    const bad = index.ready(), good = index.ready();
    expect(reply(1, { code: "failed" }, 1)).toBe(true);
    await expect(bad).rejects.toThrow("Malformed native service reply");
    reply(1, false);
    reply(2, true);
    expect(await good).toBe(true);
  } finally { host.close(); }
});

test("a failed cancel send preserves the abort reason and releases its pending request", async () => {
  const sent: number[] = [];
  const host = openServices(packet => {
    sent.push(packet[8]);
    if (packet[8] === 6) throw Error("host stopped");
  });
  try {
    const controller = new AbortController();
    const cancelled = index.ready({ signal: controller.signal });
    const reason = Error("search replaced");
    controller.abort(reason);
    await expect(cancelled).rejects.toBe(reason);
    expect(sent).toEqual([5, 6]);
    const next = Array.from({ length: 64 }, () => index.ready());
    const reply = (number: number, text: string) =>
      host.receive({ id: 0, event: EventID.serviceReply, number, second: 0, text });
    reply(1, "false");
    for (let i = 0; i < next.length; i++) reply(i + 2, "true");
    expect(await Promise.all(next)).toEqual(Array(64).fill(true));
  } finally { host.close(); }
});

test("a rejected send releases the slot and detaches its abort listener", async () => {
  let attempts = 0;
  const host = openServices(() => { attempts++; throw Error("blocked"); });
  try {
    const a = new AbortController();
    for (let i=0; i<65; i++) await expect(index.ready({signal:a.signal})).rejects.toThrow("blocked");
    a.abort();
    expect(attempts).toBe(65);
  } finally { host.close(); }
});
