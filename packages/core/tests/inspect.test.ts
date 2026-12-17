import { test, expect } from "bun:test";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { HostTree, Instance, type Input } from "../src/tree";
import { EventID } from "../src/schema";
import { Packet } from "../src/wire";
import { startInspector } from "../src/inspect";
import { listInspectors, request, type Query } from "../src/inspect/client";
import { changes } from "../src/inspect/changes";
import { monitor, type InspectorHost } from "../src/inspect/monitor";
import { directory, endpoint, Line } from "../src/inspect/socket";

const { pid } = process;
const secret = "do-not-log-this-🌊";

function fixture() {
  const packets: Uint8Array[] = [];
  const tree = new HostTree(packet => packets.push(packet.slice()), error => { throw error; });
  let presses = 0, submitted = "";
  const box = new Instance(tree, "vstack", { spacing: 8 });
  const button = new Instance(tree, "button", { label: "Add\x1b\nitem", onPress() { presses++; } });
  const field: Instance = new Instance(tree, "field", {
    label: "Name", value: secret, onChange(value: string) { field.update({ ...field.input, value }); },
    onSubmit() { submitted = String(field.sent.text); },
  });
  const toggle: Instance = new Instance(tree, "toggle", {
    label: "Enabled", value: false, onChange(value: boolean) { toggle.update({ ...toggle.input, value }); },
  });
  const slider: Instance = new Instance(tree, "slider", {
    label: "Depth", value: 0, min: -2, max: 2, onChange(value: number) { slider.update({ ...slider.input, value }); },
  });
  const web = new Instance(tree, "web", { html: secret, payload: secret });
  const metal = new Instance(tree, "metal", {
    shader: secret, uniforms: new Float32Array([1, 2]), texture: { width: 1, height: 1, pixels: new Uint8Array([7]) },
  });
  for (const child of [field, slider, button, toggle, web, metal]) box.add(child, undefined, true);
  tree.root.add(box);
  const host: InspectorHost = {
    tree, renderer: "test", title: secret,
    dispatch(batch: Input[]) {
      for (const event of batch) tree.mounted.get(event.id)?.dispatch(event);
      tree.flush();
    },
  };
  return { host, tree, box, field, slider, button, toggle, web, metal, packets,
    presses: () => presses, submitted: () => submitted };
}

function start(host: InspectorHost, enabled: boolean, actions = false, production = false) {
  const env = {
    NODE_ENV: production ? "production" : "development",
    FOREIGN_VIEWS_INSPECT: enabled ? "1" : "0",
    FOREIGN_VIEWS_INSPECT_ACTIONS: actions ? "1" : "0",
    FOREIGN_VIEWS_INSPECT_LABELS: actions ? "1" : "0",
  };
  const previous = Object.keys(env).map(key => [key, process.env[key]] as const);
  try {
    Object.assign(process.env, env);
    return startInspector(host);
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function cli(...args: string[]) {
  const script = resolve(import.meta.dir, "../../../tools/inspect.ts");
  const proc = Bun.spawn([process.execPath, script, ...args, "--pid", String(pid), "--json"], {
    stdout: "pipe", stderr: "pipe",
  });
  const [status, output, error] = await Promise.all([
    proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text(),
  ]);
  expect(error).toBe("");
  expect(status).toBe(0);
  return JSON.parse(output);
}

test("dev-only, owner-only IPC, default redaction, CLI discovery and teardown", async () => {
  const f = fixture();
  expect(start(f.host, false)).toBeUndefined();
  expect(start(f.host, true, true, true)).toBeUndefined();
  const server = start(f.host, true)!;
  expect(server).toBeDefined();
  const socket = endpoint(pid);
  try {
    expect(statSync(directory).mode & 0o077).toBe(0);
    expect(statSync(socket).mode & 0o777).toBe(0o600);
    f.tree.onCommit = server.commit;
    f.tree.flush();
    server.events([{ id: f.field.id, event: EventID.text, text: secret, number: 0 }], 1);
    server.error();
    const info = (await listInspectors()).find(x => x.pid === pid);
    expect(info).toMatchObject({ pid, nodes: 7, commits: 1, actions: false, labels: false, errors: 1 });
    const details = await Promise.all([f.field, f.web, f.metal, f.button].map(n => request(pid, { cmd: "node", id: n.id })));
    expect(details[0].props.text).toBe("[redacted]");
    expect(details[2].props.pixels).toBe("[buffer]");
    expect(details[3].props.label).toBe("[redacted]");
    const page = await request(pid, { cmd: "tree" });
    expect(page.nodes.map(x => x.id)).toEqual([f.box.id, ...f.box.sentChildren]);
    expect((await request(pid, { cmd: "tree", search: "TextField" })).nodes[0].id).toBe(f.field.id);
    expect((await request(pid, { cmd: "tree", search: "Name" })).total).toBe(0);
    const dashboard = await cli("watch");
    expect(dashboard.info.pid).toBe(pid);
    expect(dashboard.bridge.recent[0].changes.at(-1)).toEqual({ id: 0, op: "splice", keys: [] });
    expect(JSON.stringify({ info, page, details, dashboard })).not.toContain(secret);
    expect(await cli("tree", "--kind", "button")).toMatchObject({ total: 1 });
    await expect(request(pid, { cmd: "press", id: f.button.id })).rejects.toThrow("Read only");
    expect(f.presses()).toBe(0);
    await expect(request(pid, { cmd: "eval" } as unknown as Query)).rejects.toThrow("Unknown");
    await expect(request(pid, { cmd: "tree", limit: 251 })).rejects.toThrow("limit");
    await expect(request(pid, { cmd: "tree", offset: -1 })).rejects.toThrow("offset");
    await expect(request(pid, { cmd: "tree", kind: "not-a-kind" })).rejects.toThrow("kind");
    await expect(request(pid, { cmd: "tree", search: "x".repeat(17000) })).rejects.toThrow("too large");
  } finally { server.close(); }
  expect(existsSync(socket)).toBeFalse();
  await expect(request(pid, { cmd: "info" })).rejects.toThrow();
});

test("large replies survive backpressure and histories retain only bounded metadata", async () => {
  const f = fixture(), server = start(f.host, true)!;
  try {
    const packet = new Packet();
    for (let i = 1; i <= 40; i++) packet.create(i, "button", {
      label: secret, disabled: true, selected: true, width: 24, top: 4, bottom: 9,
    }, []);
    const data = packet.finish();
    const stats = {
      bytes: data.length, commands: packet.commands, properties: packet.properties, nodes: 40, encodeMs: 1, nativeMs: 2,
    };
    for (let i = 0; i < 260; i++) server.commit(stats, data);
    const response = await request(pid, { cmd: "bridge", limit: 250 });
    expect(response.recent).toHaveLength(250);
    expect(response.recent[0].seq).toBe(11);
    expect(response.recent.at(-1)?.changes).toHaveLength(32);
    expect(response.commands).toBe(260 * 40);
    expect(response.nativeMs).toBe(520);
    expect(JSON.stringify(response)).not.toContain(secret);
  } finally { server.close(); }
});

test("opt-in actions reach handlers AND update native controls with accepted values", async () => {
  const f = fixture(), server = start(f.host, true, true)!;
  try {
    f.tree.onCommit = server.commit;
    f.tree.flush();
    const found = await request(pid, { cmd: "tree", search: "ITEM" });
    expect(found.nodes[0]).toMatchObject({ label: "Add  item", parent: f.box.id, depth: 1, actions: ["press"] });
    expect((await request(pid, { cmd: "tree", search: "#" + f.slider.id })).nodes[0].id).toBe(f.slider.id);
    expect((await request(pid, { cmd: "tree", offset: 2, limit: 1 })).nodes[0].id).toBe(f.slider.id);
    expect((await request(pid, { cmd: "node", id: f.field.id })).props.text).toBe("[redacted]");
    expect(await cli("press", String(f.button.id))).toEqual({ ok: true });
    expect(f.presses()).toBe(1);
    await request(pid, { cmd: "text", id: f.field.id, value: "Joël 🌊" });
    await request(pid, { cmd: "submit", id: f.field.id });
    expect(f.submitted()).toBe("Joël 🌊");
    await request(pid, { cmd: "toggle", id: f.toggle.id, value: true });
    await request(pid, { cmd: "slider", id: f.slider.id, value: -0.25 });
    expect(f.toggle.sent.checked).toBeTrue();
    expect(f.slider.sent.value).toBe(-0.25);
    expect(f.packets.slice(1).map(p => changes(p))).toEqual([
      [{ id: f.field.id, op: "patch", keys: ["text"] }],
      [{ id: f.toggle.id, op: "patch", keys: ["checked"] }],
      [{ id: f.slider.id, op: "patch", keys: ["value"] }],
    ]);
    const log = await request(pid, { cmd: "events" });
    expect(log.count).toBe(5);
    const trace = await cli("explain", "2");
    expect(trace.events[0].event).toBe("text");
    expect(trace.commits[0].changes).toEqual([{ id: f.field.id, op: "patch", keys: ["text"] }]);
    expect(trace.bytes).toBe(f.packets[1].length);
    expect(JSON.stringify(trace)).not.toContain("Joël");
    expect(await cli("explain", "3")).toMatchObject({ bytes: 0, commits: [] });
    await expect(request(pid, { cmd: "explain", batch: -2 })).rejects.toThrow("batch");
    await expect(request(pid, { cmd: "hit", x: 0, y: 0 })).rejects.toThrow("No measured view");
    expect(log.recent.every(e => e.source === "inspector")).toBeTrue();
    expect(JSON.stringify(log)).not.toContain("Joël");
    await expect(request(pid, { cmd: "slider", id: f.slider.id, value: 3 })).rejects.toThrow("range");
    await expect(request(pid, { cmd: "toggle", id: f.toggle.id, value: "false" })).rejects.toThrow("boolean");
    await expect(request(pid, { cmd: "press", id: f.field.id })).rejects.toThrow("Unsupported");
    f.box.update({ disabled: true }); f.tree.flush();
    await expect(request(pid, { cmd: "press", id: f.button.id })).rejects.toThrow("disabled");
    f.box.update({ hidden: true }); f.tree.flush();
    await expect(request(pid, { cmd: "press", id: f.button.id })).rejects.toThrow("hidden");
    f.box.remove(f.button); f.tree.flush();
    await expect(request(pid, { cmd: "press", id: f.button.id })).rejects.toThrow("mounted");
    expect(f.presses()).toBe(1);
  } finally { server.close(); }
});

test("timing windows count one dispatch per batch and distinguish Metal FPS from pump time", () => {
  const f = fixture(), stats = monitor(f.host, false, false);
  f.tree.flush();
  for (let i = 1; i <= 260; i++) stats.frame(i);
  stats.events([
    { id: f.metal.id, event: EventID.stats, number: 59.8, text: "" },
    { id: f.web.id, event: EventID.message, number: 0, text: secret },
  ], 2.5);
  expect(stats.query({ cmd: "frames", limit: 3 })).toMatchObject({
    pumps: 260, pumpMs: 135.5, p95Ms: 248, maxMs: 260, fps: 59.8, metalId: f.metal.id, recent: [258, 259, 260],
  });
  expect(stats.query({ cmd: "events", limit: 1 })).toMatchObject({
    count: 2, dispatchMs: 2.5, recent: [{ source: "native", event: "message", id: f.web.id, batchMs: 2.5 }],
  });
  f.box.remove(f.metal); f.tree.flush();
  expect(stats.query({ cmd: "frames" })).toMatchObject({ fps: undefined });
});

test("changed field IDs skip all payload types and survive packet reuse", () => {
  const packet = new Packet();
  const props = { text: secret, width: 20, opacity: 1, glass: "capsule", hidden: false, color: 4,
    pixels: new Uint8Array(16), uniforms: new Float32Array(100), colors: [1,2] };
  packet.create(4, "metal", props, [5, 6]);
  packet.splice(2, [2, 3], [2, 4, 5]);
  packet.patch(7, { html: secret, width: 1 }, { width: 2 });
  const list = changes(packet.finish());
  packet.reset();
  packet.create(1, "button", { label: secret }, []);
  expect(list).toEqual([
    { id: 4, op: "create", keys: Object.keys(props) },
    { id: 2, op: "splice", keys: [] },
    { id: 7, op: "patch", keys: ["width", "html"] },
  ]);
  expect(changes(new Uint8Array([0]))).toEqual([]);
});

test("line framing preserves split emoji, bounds memory and rejects extra commands", () => {
  const line = new Line(24);
  const data = Buffer.from('"🌊"\n');
  expect(line.read(data.subarray(0, 3))).toBeUndefined();
  expect(line.read(data.subarray(3))).toEqual("🌊");
  expect(() => new Line(3).read(data)).toThrow("too large");
  expect(() => new Line(24).read(Buffer.from("{}\n{}\n"))).toThrow("one JSON");
  expect(() => new Line(24).read(Buffer.from("?\n"))).toThrow("Invalid JSON");
});

test("point queries and source locations are independent of labels and never expose absolute paths", () => {
  const f = fixture();
  const bounds = { x: 10, y: 20, width: 40, height: 25 };
  const id = f.button.id;
  f.host.geometry = target => target === id || (typeof target === "object" && target.x === 12 && target.y === 21)
    ? { id, bounds } : undefined;
  f.button.update({ ...f.button.input, sourceLocation: "apps/demo/src/App.tsx:11:15" });
  f.tree.flush();
  const local = monitor(f.host, false, false), optIn = monitor(f.host, false, false, true);
  const q = { cmd: "hit", x: 12, y: 21 } as const;
  expect(local.query(q)).toMatchObject({ id, bounds, label: undefined, source: undefined });
  expect(optIn.query(q)).toEqual(optIn.query({ cmd: "node", id }));
  expect(optIn.query(q)).toMatchObject({ source: { file: "apps/demo/src/App.tsx", line: 11, column: 15 } });
  expect(optIn.query({ cmd: "tree", search: "@12, 21" })).toMatchObject({ total: 1, nodes: [{ id }] });
  expect(() => optIn.query({ ...q, x: null })).toThrow("point");
  expect(() => optIn.query({ ...q, y: Infinity })).toThrow("point");
  for (const bad of ["/Users/test/App.tsx:1:1", "../test.tsx:1:1", "x/../y.tsx:1:2", "x.tsx:0:2", "a\nb.tsx:1:3"]) {
    f.button.update({ ...f.button.input, sourceLocation: bad });
    f.tree.flush();
    expect(optIn.query(q)).toMatchObject({ source: undefined });
  }
  expect(f.packets).toHaveLength(1);
});

test("the inspector distinguishes evicted commits, partial event batches and later unrelated edits", () => {
  const f = fixture(), service = monitor(f.host, true, false);
  f.tree.onCommit = service.commit;
  f.tree.flush();
  service.query({ cmd: "toggle", id: f.toggle.id, value: true });
  const bytes = f.packets[1].length;
  for (let i = 0; i < 250; i++) {
    f.box.update({ spacing: i });
    f.tree.flush();
  }
  expect(service.query({ cmd: "explain" })).toMatchObject({ batch: 1, truncated: true, commits: [], bytes });
  const event = { id: f.button.id, event: EventID.press, number: 0, text: secret };
  service.dispatch(Array(251).fill(event));
  expect(service.query({ cmd: "explain" })).toMatchObject({ batch: 2, truncated: true, commits: [], bytes: 0 });
  expect(() => service.query({ cmd: "explain", batch: 1 })).toThrow("unavailable");
});
