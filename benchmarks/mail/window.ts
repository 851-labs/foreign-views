import { summaryList, SummaryListView } from "@foreign-views/appkit";
import { writeSync } from "node:fs";
import { strict as assert } from "node:assert";
import { batch, bridgeStats, column, launch, NSWindow } from "@foreign-views/appkit";
import { VStack } from "@foreign-views/swiftui";
import { initialState, reduceMail, visible, type MailEvent, type Message } from "../../apps/mail/src/model";
import { mailSnapshot, tableProps } from "../../apps/mail/src/table";
import { ProbeView, requiredViews } from "./foreign-views.generated";

launch(() => {
  const host = process.argv[2];
  assert(host === "appkit" || host === "swiftui");
  const synced = reduceMail(initialState(), { type: "finishSync" });
  const records = visible(synced);
  let state = reduceMail(synced, { type: "select", id: records[0].id });
  let snapshot = mailSnapshot(visible(state));
  let selections = 0, edits = 0, readyMs = 0;
  let mount: ReturnType<typeof bridgeStats>, beforeScroll: typeof mount, beforeKeys: typeof mount, afterKeys: typeof mount;

  function fail(reason: string): never {
    writeSync(2, "Mail benchmark failed · " + reason + "\n");
    process.exit(1);
  }

  function render(stage: string) {
    const rows = visible(state);
    snapshot = mailSnapshot(rows, snapshot);
    const selected = state.selected ?? 0;
    const subject = rows.find(m => m.id === selected)?.subject ?? "";
    batch(() => {
      table.set(tableProps(snapshot, state.selected, select, edit));
      probe.set({ selection: selected, stage, status: "#" + selected + " " + subject });
    });
  }

  function select(m: Message) {
    if (selections === 0) beforeKeys = bridgeStats();
    if (selections === 100) afterKeys = bridgeStats();
    selections++;
    const row = selections <= 100 ? selections : selections === 101 ? 1 : 0;
    if (selections > 102 || records[row].id !== m.id) fail("Unexpected selection at " + selections + " · " + m.id);
    state = reduceMail(state, { type: "select", id: m.id });
    render(selections === 102 ? "press" : selections === 101 ? "accessibility" : "armed");
  }

  function edit(change: MailEvent) {
    if (++edits !== 1 || change.type !== "edit" || change.id !== records[0].id || change.changes.flag !== "Orange")
      fail("Stale or unexpected row action");
    state = reduceMail(state, change);
    render("marked");
  }

  function advance(step: string) {
    if (step === "armed") {
      readyMs = performance.now() - start;
      mount = bridgeStats();
      batch(() => {
        table.command("focus");
        table.command("reveal", records[0].id);
        probe.set({ stage: "armed" });
      });
      // Run after the dispatch batch has flushed.
      queueMicrotask(() => { beforeScroll = bridgeStats(); });
      return;
    }
    if (step === "narrow") state = reduceMail(state, { type: "search", query: "miller" });
    else if (step === "restore") {
      state = reduceMail(state, { type: "search", query: "" });
      state = reduceMail(state, { type: "select", id: records[1].id });
    } else if (step === "reverse") state = reduceMail(state, { type: "sort", sort: "Oldest" });
    else fail("Unexpected step " + step);
    render(step);
  }

  function complete(data: string) {
    if (selections !== 102 || edits !== 1 || beforeScroll.commits !== beforeKeys.commits)
      fail("Unexpected transition during scroll or verification");
    const result = { ...JSON.parse(data), host, readyMs, mount, beforeScroll, beforeKeys, afterKeys, total: bridgeStats() };
    writeSync(1, JSON.stringify(result) + "\n");
    queueMicrotask(() => window.close());
  }

  const table = new SummaryListView(tableProps(snapshot, state.selected, select, edit));
  const probe = new ProbeView({
    stage: "boot", selection: records[0].id, status: "Ready", layout: { height: 64, fill: true },
    onStep: advance, onFailure: fail, onResult: complete,
  });
  const children = [probe, table];
  const root = host === "appkit" ? column(children, { spacing: 0 }) : new VStack(children, { spacing: 0, grow: true, fill: true });
  const start = performance.now();
  const window = new NSWindow({
    title: "Foreign Views · Mail · " + host, width: 400, height: 535, appearance: "dark",
    background: 0x232328, host, requires: [...requiredViews, summaryList],
  });
  window.contentView = root;
  return window;
});
