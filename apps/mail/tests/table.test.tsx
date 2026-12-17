import { expect, test } from "bun:test";
import { batch } from "@foreign-views/core";
import { changes } from "../../../packages/core/src/inspect/changes";
import { mount as appkit } from "@foreign-views/appkit/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import Mail from "../src/App";
import { summaryList, SummaryListView } from "@foreign-views/appkit";
import { initialState, reduceMail, visible, type MailEvent } from "../src/model";
import { mailSnapshot, tableProps } from "../src/table";

const synced = reduceMail(initialState(), { type: "finishSync" });
const rows = visible(synced);
const [first, second] = rows;

test("the AppKit message data source has the same wire contract and callbacks in all three adapters", () => {
  const ReactTable = reactView(summaryList), SolidTable = solidView(summaryList);
  const edits: MailEvent[] = [], selection: number[] = [];
  const props = tableProps(mailSnapshot(rows), undefined, m => selection.push(m.id), e => edits.push(e));
  const plain = new SummaryListView(props);
  const a = appkit(plain), b = react(<ReactTable {...props} />), c = solid(() => SolidTable(props));
  try {
    expect(JSON.parse(new TextDecoder().decode(props.data))[0]).toEqual({
      id: first.id, title: first.name, subtitle: first.subject, detail: first.folder + " - " + first.account,
      group: first.folder, trailing: first.date,
    });
    for (const host of [a,b,c]) {
      expect(host.packets).toEqual(a.packets);
      const node = host.nodes("native")[0];
      const send = (name: string, value: unknown = first.id, rev = props.revision) =>
        host.send(node, "native", JSON.stringify({ name, value }), rev);
      send("onSelect");
      send("onSelect", -1);
      send("onSelect", first.id, 2);
      send("onSelect", 999999);
      for (const action of ["flag", "read", "Archive", "Trash", "Inbox", "unknown"]) send("onAction", { id: first.id, action });
      expect(host.errors).toEqual([]);
    }
    expect(selection).toEqual([first.id,first.id,first.id]);
    expect(edits).toHaveLength(15);
    expect(edits.every(edit => edit.type === "edit" && edit.id === first.id)).toBe(true);
    batch(() => plain.command("reveal", first.id));
    expect(changes(a.packets[1])).toEqual([{ id: plain.handle!, op: "invoke", keys: [] }]);
  } finally { a.unmount(); b.unmount(); c.unmount(); }
});

test("a mark, reader selection or an equivalent search keeps the same message data", () => {
  const a = mailSnapshot(rows);
  const b = mailSnapshot(visible(reduceMail(synced, { type: "select", id: first.id })), a);
  expect(b.revision).toBe(a.revision);
  expect(b.marks).not.toBe(a.marks);
  expect(b.data).toBe(a.data);
  const c = mailSnapshot(visible({ ...synced, query: "wor" }), b);
  const d = mailSnapshot(visible({ ...synced, query: "work" }), c);
  expect(c.rows.length).toBeGreaterThan(64);
  expect(d.data).toBe(c.data);
  const e = mailSnapshot([...d.rows].reverse(), d);
  expect(e.revision).toBe(d.revision + 1);
  expect(e.data).not.toBe(d.data);
  expect(mailSnapshot([{ ...first, body: "other" }, ...rows.slice(1)], a).data).toBe(a.data);
  expect(mailSnapshot([{ ...first, subject: "other" }, ...rows.slice(1)], a).data).not.toBe(a.data);
});

test("switching Mail lists retains search, message and undo, dropping obsolete native actions", () => {
  const app = react(<Mail />);
  const table = () => app.nodes("native").find(n => n.props.nativeType === summaryList.name)!;
  const send = (name: string, id: number, revision = table().input.revision as number) =>
    app.send(table(), "native", JSON.stringify(name === "onSelect" ? { name, value: id }
      : { name: "onAction", value: { id, action: name } }), revision);
  try {
    app.send("Finish downloading messages", "press");
    app.send(second.subject, "press");
    app.send("Use AppKit List", "press");
    expect(app.labels()).toContain(second.body);
    expect(app.nodes("list")).toHaveLength(0);
    const t = table();
    expect(t.input.selection).toBe(second.id);
    app.send("Show Selected Message", "press");
    app.tree.flush();
    expect(changes(app.packets.at(-1)!)).toContainEqual({ id: t.id, op: "invoke", keys: [] });
    const data = t.props.nativeData;
    send("onSelect", first.id);
    expect(app.labels()).toContain(first.body);
    expect(t.props.nativeData).toBe(data);
    expect(changes(app.packets.at(-1)!).find(op => op.id === t.id)?.keys).toEqual(["nativeConfig"]);
    send("flag", first.id);
    expect(app.labels()).toContain("Flagged");
    expect(t.props.nativeData).toBe(data);
    send("Archive", first.id);
    expect(app.labels()).toContain("Moved to Archive");
    app.send("Undo", "press");
    expect(app.labels()).toContain(first.body);
    const rev = t.input.revision as number;
    app.send("Search", "text", "wor");
    const prev = t.props.nativeData;
    const count = app.packets.length;
    app.send("Search", "text", "work");
    expect(table()).toBe(t);
    expect(t.props.nativeData).toBe(prev);
    expect(app.packets.slice(count).flatMap(changes).some(c => c.id === t.id)).toBe(false);
    app.send("Search", "text", "miller");
    expect(table()).toBe(t);
    expect(t.input.revision).toBeGreaterThan(rev);
    send("Trash", second.id, rev);
    expect(table()).toBe(t);
    expect(app.labels()).not.toContain("Moved to Trash");
    send("onSelect", second.id);
    expect(app.labels()).toContain(second.body);
    app.send("Use AppKit List", "press");
    expect(app.control("Search").props.text).toBe("miller");
    expect(app.labels()).toContain(second.body);
    expect(app.nodes("list")).toHaveLength(1);
    expect(() => t.command("focus")).toThrow("mounted");
    app.send(t, "native", JSON.stringify({ name: "onAction", value: { action: "Archive", id: second.id } }));
    expect(app.labels()).toContain(second.body);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("a native draft selection opens the same editor and an empty table can recover", () => {
  const app = react(<Mail />);
  try {
    app.send("Use AppKit List", "press");
    app.send("Search", "text", "absent message");
    expect(app.labels()).toContain("No Results");
    expect(app.nodes("native")).toHaveLength(0);
    app.send("All Drafts", "press");
    const t = app.nodes("native")[0];
    const firstDraft = visible({ ...synced, box: { folder: "Drafts" } })[0];
    app.send(t, "native", JSON.stringify({ name: "onSelect", value: firstDraft.id }), 1);
    expect(app.control("Subject").props.text).toBe(firstDraft.subject);
    expect(t.input.selection).toBe(firstDraft.id);
    app.send("Cancel", "press");
    expect(t.input.selection).toBeUndefined();
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
