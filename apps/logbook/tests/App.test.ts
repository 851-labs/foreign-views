import { expect, test } from "bun:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { table, search, segments, editor } from "@foreign-views/appkit";
import { EventID, createViewRoot, startHotSession, withHotReload } from "@foreign-views/core";
import { stageOwner } from "../../../packages/appkit/src/session";
import { mount } from "@foreign-views/appkit/testing";
import { changes } from "../../../packages/core/src/inspect/changes";
import App from "../src/App";
import { sample, readLog, parseLog, detail, maxRows } from "../src/model";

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
    const send = (id: keyof typeof views, name: string, value: unknown, revision?: number) =>
      app.send(control(id), "native", JSON.stringify({ name, value }), revision);
    expect(app.nodes().length).toBeLessThan(60);
    expect(app.nodes().slice(1).every(n => n.kind === "native")).toBe(true);
    const data = control("table").props.nativeData as Uint8Array;
    expect(new DataView(data.buffer).getUint32(0, true)).toBe(100_000);
    send("search","onChange","queue",1);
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

test("reloading keeps the open snapshot and filters and invalidates an unfinished open", async () => {
  const end = startHotSession();
  const pending = Promise.withResolvers<ReturnType<typeof sample>>();
  const app = createViewRoot(() => {}, error => { throw error; });
  let release: (() => void) | undefined;
  function reload() {
    const next = withHotReload(() => stageOwner(() => {
      app.render(App(sample(10), async path => path === "slow" ? pending.promise : { ...sample(55), name: "chosen" }));
    }));
    release?.();
    release = next;
  }
  const find = (name: string) => [...app.tree.mounted.values()].find(n => n.props.nativeType === name)!;
  const props = (name: string) => JSON.parse(String(find(name).props.nativeConfig));
  try {
    reload();
    const open = find("appkit.open@1").input.onOpen as (path: string) => Promise<void>;
    await open("chosen");
    (find(search.name).input.onChange as (q: string) => void)("gateway");
    (find(segments.name).input.onChange as (i: number) => void)(1);
    (find(table.name).input.onSelect as (id: string) => void)("6");
    const stale = open("slow");
    reload();
    pending.resolve(sample(3));
    await stale;
    expect(props(table.name)).toMatchObject({ query: "gateway", filterValue: "Error", selection: "6" });
    expect(props(search.name).value).toBe("gateway");
    expect(props(segments.name).selected).toBe(1);
    expect(props(editor.name).text).toContain("Upstream request timed out");
    const data = find(table.name).props.nativeData as Uint8Array;
    expect(new DataView(data.buffer).getUint32(0, true)).toBe(55);
  } finally { release?.(); app.unmount(); end(); }
});

test("native menu commands focus controls, select a level and open a file without moving the data again", () => {
  const ui = mount(App(sample(20)));
  const root = ui.tree.root.children[0];
  const spec = () => JSON.parse(String(root.sent.menuBar));
  const scope = () => spec().menus[1].items.at(-1).items;
  const choose = (text: string, number = spec().generation) =>
    ui.dispatch([{ id: root.id, event: EventID.menuCommand, number, text }]);
  try {
    expect(scope()[0].checked).toBe(true);
    choose("level.Error");
    expect(scope()[1].checked).toBe(true);
    const data = (k: string) => JSON.parse(String(ui.nodes().find(n => n.props.nativeType === k)?.sent.nativeConfig));
    expect(data(table.name).filterValue).toBe("Error");
    expect(data(segments.name).selected).toBe(1);
    choose("level.Info", 1);
    expect(data(segments.name).selected).toBe(1);
    choose("find");
    expect(data(search.name).focusToken).toBe(1);
    choose("list");
    expect(data(table.name).focusToken).toBe(2);
    choose("open");
    expect(changes(ui.packets.at(-1)!)[0].op).toBe("invoke");
    expect(ui.packets.slice(1).flatMap(changes).some(c => c.keys.includes("nativeData"))).toBe(false);
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
});

test("jumping to the last page and back retains a local file, search and selected record", async () => {
  const input = { ...sample(28), name: "Fixture record" };
  const ui = mount(App(sample(12), async () => input));
  const root = ui.tree.root.children[0];
  const find = (name: string) => ui.nodes().find(n => n.props.nativeType === name)!;
  const props = (name: string) => JSON.parse(String(find(name).sent.nativeConfig));
  function menu(text: string) {
    const number = JSON.parse(String(root.sent.menuBar)).generation;
    ui.dispatch([{id:root.id, event:EventID.menuCommand, text, number}]);
  }
  try {
    await (find("appkit.open@1").input.onOpen as (s: string) => Promise<void>)("file");
    ui.send(find(search.name), "native", '{"name":"onChange","value":"preview"}', 1);
    ui.send(find(table.name), "native", '{"name":"onSelect","value":"3"}', 2);
    menu("pages");
    const id = "appkit.paged-table@1";
    expect(props(id)).toMatchObject({total:1_000_000, targetRow:999_999});
    expect(find(id).sent.nativeData).toBeUndefined();
    ui.send(find(id), "native", '{"name":"onRequest","value":999936}', 1);
    await Bun.sleep(1);
    const bytes = find(id).sent.nativeData as Uint8Array;
    expect(new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)).toBe(64);
    ui.send(find(id), "native", '{"name":"onSelect","value":"1000000"}', 1);
    expect(props(editor.name).text).toContain("Expired unused thumbnails");
    ui.send(find(search.name), "native", '{"name":"onSubmit","value":"23,453"}');
    expect(props(id).targetRow).toBe(23452);
    ui.send(find(search.name), "native", '{"name":"onSubmit","value":"0"}');
    expect(props(id).targetRow).toBe(23452);
    menu("back");
    expect(props(table.name)).toMatchObject({ query: "preview", selection: "3" });
    expect(props(editor.name).text).toContain("Scheduled preview generation");
    expect(ui.nodes().some(n => String(n.sent.nativeConfig).includes("Fixture record"))).toBe(true);
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
});
