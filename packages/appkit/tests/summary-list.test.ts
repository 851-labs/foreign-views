import { expect, test } from "bun:test";
import { packSummaryMarks, packSummaryRows, SummaryListView } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";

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
