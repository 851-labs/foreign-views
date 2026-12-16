import { expect, test } from "bun:test";
import { batch, column, createHotState, NSButton, onHotDispose } from "@foreign-views/appkit";
import { createViewRoot, signal, startHotSession, withHotReload } from "@foreign-views/core";
import { stageOwner } from "../src/session";
import { detail, inputFor } from "../../core/src/inspect/elements";
import { ModuleView, defineNativeView } from "@foreign-views/core";
import { mount } from "@foreign-views/appkit/testing";

test("rejected root swaps preserve working callbacks, subscriptions and tree order", () => {
  let fail = false, calls = 0;
  const hidden = signal(false);
  const packets: Uint8Array[] = [];
  const app = createViewRoot(bytes => {
    if (fail) throw Error("Rejected native layout");
    packets.push(bytes.slice());
  }, error => { throw error; });
  const old = new NSButton({ title: "Old", layout: { bindProps: { disabled: hidden } }, onPress() { calls++; } });
  const next = new NSButton({ title: "New", onPress() { calls += 10; } });
  const group = column([old]);
  try {
    app.render(group);
    const oldNode = app.tree.mounted.get(old.handle!)!;
    const ev = inputFor(oldNode, "press", undefined);
    fail = true;
    expect(() => app.render(next)).toThrow("Rejected");
    expect(next.handle).toBeUndefined();
    expect(app.tree.mounted.size).toBe(3);
    expect(app.tree.root.children[0].id).toBe(group.handle!);
    fail = false;
    app.dispatch([ev]);
    expect(calls).toBe(1);
    batch(() => hidden.set(true));
    expect(oldNode.sent.disabled).toBe(true);
    const extra = new NSButton({ title: "Never sent" });
    batch(() => {
      group.setChildren([old, extra]);
      old.set({ title: "Obsolete" });
      app.render(next);
    });
    expect(app.tree.mounted.size).toBe(2);
    expect(extra.handle).toBeUndefined();
    expect(old.handle).toBeUndefined();
    const count = packets.length;
    batch(() => hidden.set(false));
    expect(packets).toHaveLength(count);
    app.dispatch([ev, inputFor(app.tree.mounted.get(next.handle!)!, "press", undefined)]);
    expect(calls).toBe(11);
  } finally { app.unmount(); }
});

test("AppKit hot state is scoped, versioned and isolated from failed candidates", () => {
  const end = startHotSession();
  const disposals: string[] = [];
  let release: (() => void) | undefined;
  try {
    const state = () => createHotState("app", { counter: 0 });
    release = stageOwner(() => {
      state().value.counter = 7;
      onHotDispose(() => disposals.push("first"));
    });
    expect(() => withHotReload(() => stageOwner(() => {
      state().value.counter = 19;
      onHotDispose(() => disposals.push("bad"));
      throw Error("Bad candidate");
    }))).toThrow("Bad candidate");
    expect(disposals).toEqual(["bad"]);
    const next = withHotReload(() => stageOwner(() => {
      expect(state().value.counter).toBe(7);
      expect(createHotState("app", 1, 2).value).toBe(1);
      onHotDispose(() => disposals.push("second"));
    }));
    release();
    release = next;
    release();
    release();
    expect(disposals).toEqual(["bad","first","second"]);
    const fresh = withHotReload(() => stageOwner(() => { expect(state().value.counter).toBe(0); }));
    fresh();
  } finally { release?.(); end(); }
});

test("AppKit inspector discloses button titles only with opt-in and never routes arbitrary native events", () => {
  const button = new NSButton({ title: "Private title", onPress() {} });
  const custom = new ModuleView(defineNativeView({
    name: "private.button@1", props: { title: "string" }, events: { onPress: "void" },
  }), { title: "Private title", onPress() {} });
  const host = mount(column([button,custom]));
  try {
    const action = host.tree.mounted.get(button.handle!)!;
    const other = host.tree.mounted.get(custom.handle!)!;
    expect(JSON.stringify(detail(action, false))).not.toContain("Private title");
    expect(detail(action, true).label).toBe("Private title");
    expect(JSON.stringify(detail(other, true))).not.toContain("Private title");
    expect(() => inputFor(other, "press", undefined)).toThrow("Unsupported");
    expect(() => inputFor(action, "press", "onOpen")).toThrow("takes no value");
  } finally { host.unmount(); }
});
