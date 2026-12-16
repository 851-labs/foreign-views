import { test, expect } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { EventID, hotSlot, startHotSession, withHotReload } from "@foreign-views/core";
import { createElement } from "react";
import { createRoot as reactRoot, useHotState, Button } from "@foreign-views/react";
import { createComponent, createRoot as solidRoot } from "@foreign-views/solid";
import { createSolidReload } from "../../packages/solid/tools/refresh";

const dev = test.skipIf(process.env.NODE_ENV === "production");

async function fixture(run: (entry: string) => Promise<void>) {
  await mkdir(".build", { recursive: true });
  const dir = await mkdtemp(resolve(".build/session-test-"));
  const stop = startHotSession();
  try { await run(dir + "/App.tsx"); }
  finally { stop(); await rm(dir, { recursive: true, force: true }); }
}

test("restoration is off unless the development runner starts a session", () => {
  expect(withHotReload(() => hotSlot("react", "draft", 1))).toBeUndefined();
  if (process.env.NODE_ENV === "production") {
    const stop = startHotSession();
    try { expect(hotSlot("solid", "draft", 1)).toBeUndefined(); }
    finally { stop(); }
  }
});

dev("restore only one unambiguous live value with the matching renderer, key and version", () => {
  const stop = startHotSession();
  const get = () => hotSlot("react", "draft", 1)!;
  try {
    expect(() => startHotSession()).toThrow("already running");
    expect(() => hotSlot("react", " ", 1)).toThrow("key");
    expect(() => hotSlot("react", "draft", 0)).toThrow("version");
    const release = get().track(() => undefined);
    const other = get().track(() => "duplicate");
    withHotReload(() => expect(get().saved).toBeUndefined());
    other();
    expect(get().saved).toBeUndefined();
    expect(() => withHotReload(() => {
      release();
      expect(withHotReload(() => get().saved)).toEqual({ value: undefined });
      expect(hotSlot("react", "draft", 2)?.saved).toBeUndefined();
      expect(hotSlot("react", "other", 1)?.saved).toBeUndefined();
      expect(hotSlot("solid", "draft", 1)?.saved).toBeUndefined();
      throw Error("broken edit");
    })).toThrow("broken edit");
    expect(get().saved).toBeUndefined();
    withHotReload(() => expect(get().saved).toBeUndefined());
  } finally { stop(); }
  expect(get()).toBeUndefined();
});

dev("React restores the explicit field across a real hook signature change", () => fixture(async entry => {
  const { compile } = await import("../../tools/refresh");
  const errors: unknown[] = [];
  const root = reactRoot(() => {}, e => errors.push(e));
  async function edit(extra: boolean, version = 1) {
    await Bun.write(entry, `
      import { useState } from "react";
      import { Button, useHotState } from "@foreign-views/react";
      export const windowOptions = {title: "Draft", width: 300, height: 180};
      export default function Draft() {
        ${extra ? "useState(0);" : ""}
        const [draft, setDraft] = useHotState("draft", () => "empty", ${version});
        const [ordinary, setOrdinary] = useState(0);
        return <Button onPress={() => { setDraft("edited"); setOrdinary(1); }}>{draft} {ordinary}</Button>;
      }`);
    const next = await compile(entry);
    withHotReload(() => { next.apply(); root.render(createElement(next.app.default)); });
  }
  const button = () => root.tree.root.children[0];
  const press = () => root.dispatch([{ id: button().id, event: EventID.press, number: 0, text: "" }]);
  try {
    await edit(false);
    press();
    expect(button().props.label).toBe("edited 1");
    const before = button();
    await edit(true);
    expect(button()).not.toBe(before);
    expect(button().props.label).toBe("edited 0");
    await edit(true, 2);
    expect(button().props.label).toBe("empty 0");
    expect(errors).toEqual([]);
  } finally { root.unmount(); }
}));

dev("retained React hooks honor a schema change and ordinary key changes reset", () => {
  const stop = startHotSession();
  const errors: unknown[] = [];
  const root = reactRoot(() => {}, e => errors.push(e));
  function Draft({ version }: { version: number }) {
    const [draft, update] = useHotState("draft", "version " + version, version);
    return createElement(Button, { label: draft, onPress: () => update("changed") });
  }
  const show = (key: string, version: number) => root.render(createElement(Draft, { key, version }));
  const button = () => root.tree.root.children[0];
  const change = () => {
    root.dispatch([{ id: button().id, event: EventID.press, number: 0, text: "" }]);
    expect(button().props.label).toBe("changed");
  };
  try {
    show("first", 1);
    change();
    withHotReload(() => show("first", 2));
    expect(button().props.label).toBe("version 2");
    change();
    show("second", 2);
    expect(button().props.label).toBe("version 2");
    root.unmount();
    withHotReload(() => expect(hotSlot("react", "draft", 2)?.saved).toBeUndefined());
    expect(errors).toEqual([]);
  } finally { root.unmount(); stop(); }
});

dev("Solid restores a signal across owner replacement and forgets disposed owners", () => fixture(async entry => {
  const errors: unknown[] = [];
  const root = solidRoot(() => {}, e => errors.push(e));
  const reload = createSolidReload(entry, app => root.render(() => createComponent(app.default, {})));
  async function edit(name: string, version: number) {
    await Bun.write(entry, `
      import { createSignal } from "solid-js";
      import { Button, createHotSignal } from "@foreign-views/solid";
      export const windowOptions = {title: "Draft", width: 300, height: 180};
      export default function ${name}() {
        const [draft, setDraft] = createHotSignal("draft", "empty", ${version});
        const [ordinary, setOrdinary] = createSignal(0);
        return <Button onPress={() => { setDraft("edited"); setOrdinary(1); }}>{draft()} {ordinary()}</Button>;
      }`);
    await reload();
  }
  const button = () => root.tree.root.children[0];
  try {
    await edit("Draft", 1);
    const before = button();
    root.dispatch([{ id: before.id, event: EventID.press, number: 0, text: "" }]);
    expect(button().props.label).toBe("edited 1");
    await edit("NewDraft", 1);
    expect(button()).not.toBe(before);
    expect(button().props.label).toBe("edited 0");
    await edit("NewDraft", 2);
    expect(button().props.label).toBe("empty 0");
    root.unmount();
    withHotReload(() => expect(hotSlot("solid", "draft", 2)?.saved).toBeUndefined());
    expect(errors).toEqual([]);
  } finally { root.unmount(); }
}));
