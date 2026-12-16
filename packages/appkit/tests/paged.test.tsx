import { expect, test } from "bun:test";
import { useSyncExternalStore } from "react";
import { column, pagedTable, PagedRows, PagedTableView, type PageRequest, type TableRow } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { nativeComponent as reactComponent } from "@foreign-views/react";
import { mount as mountReact } from "@foreign-views/react/testing";
import { nativeComponent as solidComponent } from "@foreign-views/solid";
import { createSignal, onCleanup } from "@foreign-views/solid/client";
import { mount as mountSolid } from "@foreign-views/solid/testing";
import { changes } from "../../core/src/inspect/changes";

const columns = [{ title: "Column", width: 140 }];
const rows = (start: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: String(start + i), cells: ["Row " + (start + i)] }));
const fetchPage = (start: number) => JSON.stringify({ name: "onRequest", value: start });

test("AppKit, React and Solid mount constant-sized page headers and send identical loaded pages", async () => {
  const source = () => new PagedRows({ total: 1_000_000, columns, read: ({start, count}) => rows(start, count) });
  const a = source(), b = source(), c = source();
  const View = reactComponent(pagedTable), SolidView = solidComponent(pagedTable);
  function Table() {
    return <View {...useSyncExternalStore(b.subscribe, b.get)} />;
  }
  const hosts = [mount(new PagedTableView(a)), mountReact(<Table />), mountSolid(() => {
    const [props, set] = createSignal(c.get());
    onCleanup(c.subscribe(() => set(c.get())));
    return SolidView({ get total() { return props().total; }, get revision() { return props().revision; },
      get data() { return props().data; }, get pageToken() { return props().pageToken; },
      get pageStart() { return props().pageStart; }, get failed() { return props().failed; },
      pageSize: c.get().pageSize, columnSpec: c.get().columnSpec, onRequest: c.get().onRequest });
  })];
  try {
    for (const app of hosts) {
      expect(app.packets[0].length).toBeLessThan(300);
      expect(app.nodes("native")[0].props.nativeData).toBeUndefined();
      app.send(app.nodes("native")[0], "native", fetchPage(0), 1);
    }
    await Bun.sleep(1);
    for (const app of hosts) {
      expect(app.packets).toHaveLength(2);
      app.send(app.nodes("native")[0], "native", fetchPage(999936), 1);
    }
    await Bun.sleep(1);
    for (const app of hosts) {
      expect(app.errors).toEqual([]);
      const data = app.nodes("native")[0].sent.nativeData as Uint8Array;
      expect(new DataView(data.buffer, data.byteOffset).getUint32(0, true)).toBe(64);
      expect(new TextDecoder().decode(data)).toContain("Row 999999");
      expect(app.packets).toEqual(hosts[0].packets);
    }
  } finally { for (const app of hosts) app.unmount(); }
  for (const source of [a,b,c]) expect(source.get().data).toBeUndefined();
});

test("late pages and errors are ignored after jumps, reload, detach, remount and disposal", async () => {
  const reads: { request: PageRequest; job: ReturnType<typeof Promise.withResolvers<TableRow[]>> }[] = [];
  const errors: unknown[] = [];
  const data = new PagedRows({ columns, total: 1024, pageSize: 128, onError: error => errors.push(error),
    read(request) {
      const job = Promise.withResolvers<TableRow[]>();
      reads.push({ request, job });
      return job.promise;
    },
  });
  const table = new PagedTableView(data);
  const root = column([table]);
  const app = mount(root);
  const need = (offset: number, revision = data.get().revision) =>
    app.send(app.nodes("native").find(n => n.id === table.handle)!, "native", fetchPage(offset), revision);
  try {
    for (const offset of [1,127,1024,1280,-2]) need(offset);
    expect(reads).toHaveLength(0);
    need(0);
    need(896);
    expect(reads[0].request.signal.aborted).toBe(true);
    reads[0].job.resolve(rows(0,128));
    await Promise.resolve();
    expect(app.packets).toHaveLength(1);
    need(-1);
    expect(reads[1].request.signal.aborted).toBe(true);
    reads[1].job.reject(Error("cancelled"));
    need(128);
    data.reload(200);
    need(128,1);
    expect(reads).toHaveLength(3);
    expect(reads[2].request.signal.aborted).toBe(true);
    reads[2].job.resolve(rows(128,128));
    need(128);
    expect(reads[3].request.count).toBe(72);
    reads[3].job.resolve(rows(128,72));
    await Bun.sleep(1);
    expect(table.props.pageStart).toBe(128);
    expect(table.props.data).toBeDefined();
    table.reveal(199).focus();
    await Bun.sleep(1);
    expect(changes(app.packets.at(-1)!).some(c => c.keys.includes("nativeData"))).toBe(false);
    expect(() => table.reveal(200)).toThrow();
    need(0);
    root.setChildren([]);
    expect(reads[4].request.signal.aborted).toBe(true);
    expect(table.props.data).toBeUndefined();
    root.setChildren([table]);
    await Bun.sleep(1);
    reads[4].job.resolve(rows(0,128));
    await Bun.sleep(1);
    expect(table.props.data).toBeUndefined();
    need(0);
    expect(errors).toEqual([]);
  } finally { app.unmount(); }
  expect(reads.at(-1)!.request.signal.aborted).toBe(true);
  reads.at(-1)!.job.resolve([]);
  await Promise.resolve();
  expect(errors).toEqual([]);
});

test("malformed pages publish a failed range, then retry and empty successfully", async () => {
  const errors: unknown[] = [];
  let malformed = true;
  const data = new PagedRows({ columns, total: 3,
    read: () => rows(0, malformed ? 2 : 3), onError: error => errors.push(error) });
  const table = new PagedTableView(data);
  const app = mount(table);
  try {
    const request = () => app.send(app.nodes("native")[0], "native", fetchPage(0), 1);
    request();
    await Bun.sleep(1);
    expect(table.props).toMatchObject({failed:true, pageToken:1, pageStart:0});
    expect(errors.map(String).join("")).toContain("Expected 3");
    malformed = false;
    table.retry();
    request();
    await Bun.sleep(1);
    expect(table.props.failed).toBeUndefined();
    expect(table.props.pageToken).toBe(2);
    expect(table.props.data).toBeDefined();
    data.reload(0);
    await Bun.sleep(1);
    expect(app.nodes("native")[0].sent.nativeData).toBeUndefined();
    expect(() => data.reload(1_000_001)).toThrow();
    expect(() => new PagedRows({columns, total:12, pageSize:8, read:()=>[]})).toThrow();
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
