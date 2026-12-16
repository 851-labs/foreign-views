import { expect, test } from "bun:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { table, search, segments, editor } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { changes } from "../../../packages/core/inspect/changes";
import App from "../App";
import { sample, readLog, parseLog, detail, maxRows } from "../model";

const bytes = (s: string) => new TextEncoder().encode(s);
const jsonl = '{"msg":"résumé","level":"warn","time":"2026-03-03T10:11:45Z","module":"Composer"}';

test("open a local log and preserve physical line numbers, UTF-8, JSON and malformed lines", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "fv-logbook-"));
  try {
    const file = join(scratch, "studio.log");
    await writeFile(file, "07:20:18 ERROR: no route\r\n\r\n" + jsonl + "\n{broken\n");
    const log = await readLog(file);
    expect(log.name).toEqual("studio.log");
    expect(log.rows.map(row => row.id)).toEqual(["1","3","4"]);
    expect(log.rows[0].cells.slice(0,2)).toEqual(["07:20:18","Error"]);
    expect(log.rows[1].cells).toEqual(["10:11:45","Warning","Composer","résumé"]);
    expect(JSON.parse(detail(log.rows[1]))).toEqual(JSON.parse(jsonl));
    expect(detail(log.rows[2])).toEqual("{broken");
    expect((await readLog(file + ".missing").catch(e => e.message))).not.toContain(scratch);
  } finally { await rm(scratch, { recursive: true }); }
});

test("reject malformed files and enforce both record and byte limits", () => {
  const parse = (data: Uint8Array) => parseLog(data, "test");
  expect(() => parse(new Uint8Array([0xff]))).toThrow("UTF-8");
  expect(() => parse(bytes("a\0b"))).toThrow("binary");
  expect(() => parse(bytes(" \n "))).toThrow("empty");
  expect(() => parse(new Uint8Array(12 * 1024 * 1024 + 1))).toThrow("12 MiB");
  expect(() => parse(bytes("a".repeat(32_769)))).toThrow("Line 1");
  expect(() => parse(bytes("a\n".repeat(maxRows + 1)))).toThrow("100,000");
});

test("100,000 entries use a bounded view tree. Search, filtering and selection skip table data", () => {
  const app = mount(App());
  try {
    const views = { table, search, segments, editor };
    const control = (name: keyof typeof views) => app.nodes().find(n => n.props.nativeType === views[name].name)!;
    const send = (id: keyof typeof views, name: string, value: unknown) => app.send(control(id), "native", JSON.stringify({ name, value }));
    expect(app.nodes().length).toBeLessThan(60);
    expect(app.nodes().slice(1).every(n => n.kind === "native")).toBe(true);
    const data = control("table").props.nativeData as Uint8Array;
    expect(new DataView(data.buffer).getUint32(0, true)).toBe(100_000);
    send("search","onChange","queue");
    send("segments","onChange",1);
    expect(JSON.parse(String(control("table").props.nativeConfig))).toMatchObject({ query: "queue", filterValue: "Error" });
    send("table","onSelect","7");
    expect(JSON.parse(String(control("editor").props.nativeConfig)).text).toContain("Queued request");
    send("table","onSelect","");
    expect(JSON.parse(String(control("editor").props.nativeConfig)).text).toBe("");
    for (const packet of app.packets.slice(1)) {
      expect(packet.byteLength).toBeLessThan(2048);
      expect(changes(packet).flatMap(c => c.keys)).not.toContain("nativeData");
    }
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("a newer file wins, stale reads and errors cannot overwrite a good snapshot", async () => {
  const slow = Promise.withResolvers<ReturnType<typeof sample>>();
  const app = mount(App(sample(20), async path => {
    if (path === "slow") return slow.promise;
    if (path === "bad") throw Error("Unreadable file");
    return parseLog(bytes(jsonl), path);
  }));
  try {
    const button = app.nodes().find(n => n.props.nativeType === "appkit.open@1")!;
    const open = button.input.onOpen as (path: string) => Promise<void>;
    const first = open("slow");
    await open("new");
    slow.resolve(sample(42));
    await first;
    await open("bad");
    const state = app.nodes().map(n => n.props.nativeConfig).join("\n");
    expect(state).toContain("résumé");
    expect(state).toContain("Unreadable file");
    expect(state).not.toContain("Studio · sample");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
