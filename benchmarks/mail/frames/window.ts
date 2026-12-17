import { summaryList, SummaryListView } from "@foreign-views/appkit";
import { strict as assert } from "node:assert";
import { writeSync } from "node:fs";
import { batch, column, launch, NSWindow } from "@foreign-views/appkit";
import { VStack } from "@foreign-views/swiftui";
import { initialState, reduceMail, visible, type Message } from "../../../apps/mail/src/model";
import { mailSnapshot, tableProps } from "../../../apps/mail/src/table";
import { FrameObserverView, requiredViews } from "./foreign-views.generated";

launch(() => {
  const host = process.argv[2];
  assert(host === "appkit" || host === "swiftui");
  let state = reduceMail(initialState(), { type: "finishSync" });
  const items = visible(state);
  let snapshot = mailSnapshot([]);
  let selections = 0;
  function fail(reason: string): never {
    writeSync(2, "Frame observation failed · " + reason + "\n");
    process.exit(1);
  }
  function select(message: Message) {
    const index = items.findIndex(m => m.id === message.id);
    if (index < 0 || index !== 4 - Math.abs(selections % 8 - 4)) fail("Wrong highlight index " + index);
    selections++;
    state = reduceMail(state, { type: "select", id: message.id });
    snapshot = mailSnapshot(visible(state), snapshot);
    batch(() => {
      table.set(tableProps(snapshot, message.id, select, () => fail("Unexpected action")));
      observer.set({ index });
    });
  }
  const table = new SummaryListView(tableProps(snapshot, undefined, select, () => fail("Unexpected action")));
  const observer = new FrameObserverView({
    index: -1, layout: { height: 64, fill: true },
    onFill() { batch(() => { select(items[0]); table.command("focus"); }); },
    onFailure: fail,
    onResult(data) {
      if (selections !== 61) fail("Incomplete keyboard pass");
      writeSync(1, JSON.stringify({ ...JSON.parse(data), host }) + "\n");
      queueMicrotask(() => window.close());
    },
  });
  const content = [observer, table];
  const window = new NSWindow({
    host, title: "Foreign Views · Mail frames · " + host, width: 400, height: 535, appearance: "dark",
    background: 0x232328, requires: [...requiredViews, summaryList],
  });
  window.contentView = host === "appkit" ? column(content, { spacing: 0 })
    : new VStack(content, { spacing: 0, grow: true, fill: true });
  return window;
});
