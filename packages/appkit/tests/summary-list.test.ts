import { expect, test } from "bun:test";
import { batch, packSummaryMarks, packSummaryRows, SummaryListView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { changes } from "../../core/src/inspect/changes";

test("summary list handles and marks use stable row IDs", () => {
  const row = { id: 7, title: "Report", subtitle: "Review" };
  expect(() => packSummaryRows([row, row])).toThrow("unique");
  expect(() => packSummaryRows([{ ...row, id: 0 }])).toThrow("positive");
  expect(() => packSummaryMarks([{ id: 7, unread: true, flag: -1 }])).toThrow("RGB");
  const actions: string[] = [];
  const list = new SummaryListView({
    revision: 2, data: packSummaryRows([row]), actions: [{ id: "open", label: "Open" }],
    onAction: ({ id, action }) => actions.push(action + id),
  });
  const app = mount(list);
  try {
    const event = JSON.stringify({ name: "onAction", value: { id: 7, action: "open" } });
    app.send(app.nodes("native")[0], "native", event, 1);
    expect(actions).toEqual([]);
    app.send(app.nodes("native")[0], "native", event, 2);
    expect(actions).toEqual(["open7"]);
  } finally { app.unmount(); }
});

test("marking and clearing a summary row preserves its data and selection", () => {
  const data = packSummaryRows([{ id: 7, title: "Report", subtitle: "Review" }]);
  const list = new SummaryListView({ revision: 1, data, selection: 7 });
  const app = mount(list);
  try {
    for (const marks of [[{ id: 7, unread: true, flag: 0xff8844 }], []]) {
      batch(() => list.set({ marks: packSummaryMarks(marks) }));
      const sent = app.nodes("native")[0].sent;
      const config = JSON.parse(String(sent.nativeConfig));
      expect(JSON.parse(config.marks)).toEqual(marks);
      expect(config).toMatchObject({ revision: 1, selection: 7 });
      expect(sent.nativeData).toBe(data);
      expect(changes(app.packets.at(-1)!)).toEqual([{ id: list.handle!, op: "patch", keys: ["nativeConfig"] }]);
    }
  } finally { app.unmount(); }
});
