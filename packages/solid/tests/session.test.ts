import { test, expect } from "bun:test";
import { EventID, hotSlot, withHotReload } from "@foreign-views/core";
import { createComponent, createRoot as solidRoot } from "@foreign-views/solid";
import { withSessionEntry } from "../../core/tests/session-fixture";
import { createSolidReload } from "../src/refresh";

const dev = test.skipIf(process.env.NODE_ENV === "production");

dev("a Solid store transfers a plain snapshot to a fresh owner only at matching versions", () =>
  withSessionEntry(async entry => {
    const errors: unknown[] = [];
    const root = solidRoot(() => {}, error => errors.push(error));
    const reload = createSolidReload(entry, app => root.render(() => createComponent(app.default, {})));
    async function edit(name: string, version: number) {
      await Bun.write(entry, `
        import { createHotState } from "@foreign-views/solid";
        import { Button } from "@foreign-views/swiftui/solid";
        import { createStore } from "solid-js/store";
        export const windowOptions = { title: "Steps", width: 320, height: 220 };
        export default function ${name}() {
          const [state, set] = createHotState("score", { pads: [false] }, initial => createStore(initial),
            ([data]) => ({ pads: [...data.pads] }), ${version});
          return <Button onPress={() => set("pads", 0, value => !value)}>{state.pads[0] ? "On" : "Off"}</Button>;
        }`);
      await reload();
    }
    const button = () => root.tree.root.children[0];
    const toggle = () => root.dispatch([{ id: button().id, event: EventID.press, text: "", number: 0 }]);
    try {
      await edit("Player", 1);
      const initial = button();
      toggle();
      await edit("NewPlayer", 1);
      expect(button()).not.toBe(initial);
      expect(button().sent.label).toBe("On");
      toggle();
      expect(button().sent.label).toBe("Off");
      toggle();
      await edit("ThirdPlayer", 2);
      expect(button().sent.label).toBe("Off");
      expect(errors).toEqual([]);
    } finally { root.unmount(); }
  }));

dev("Solid restores a signal across owner replacement and forgets disposed owners", () => withSessionEntry(async entry => {
  const errors: unknown[] = [];
  const root = solidRoot(() => {}, e => errors.push(e));
  const reload = createSolidReload(entry, app => root.render(() => createComponent(app.default, {})));
  async function edit(name: string, version: number) {
    await Bun.write(entry, `
      import { createSignal } from "solid-js";
      import { createHotSignal } from "@foreign-views/solid";
      import { Button } from "@foreign-views/swiftui/solid";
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
