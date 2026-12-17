import { test, expect } from "bun:test";
import { createElement } from "react";
import { EventID, hotSlot, startHotSession, withHotReload } from "@foreign-views/core";
import { createRoot as reactRoot, useHotState } from "@foreign-views/react";
import { Button } from "@foreign-views/swiftui/react";
import { withSessionEntry } from "../../core/tests/session-fixture";

const dev = test.skipIf(process.env.NODE_ENV === "production");

dev("React restores the explicit field across a real hook signature change", () => withSessionEntry(async entry => {
  const { compile } = await import("../../../tools/cli/refresh");
  const errors: unknown[] = [];
  const root = reactRoot(() => {}, e => errors.push(e));
  async function edit(extra: boolean, version = 1) {
    await Bun.write(entry, `
      import { useState } from "react";
      import { useHotState } from "@foreign-views/react";
      import { Button } from "@foreign-views/swiftui/react";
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
