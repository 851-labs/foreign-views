import { expect, test } from "bun:test";
import { batch, column, editor, NSSearchField, NSTextView, type TextEdit } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { nativeComponent as reactView } from "@foreign-views/react";
import { nativeComponent as solidView } from "@foreign-views/solid";
import { createSignal } from "@foreign-views/solid/client";

const change = (value: string) => JSON.stringify({ name: "onChange", value });

test("AppKit, React and Solid echo the latest accepted edit number", () => {
  const Editor = reactView(editor), SolidEditor = solidView(editor);
  const edits: TextEdit[] = [];
  const props = { editable: true, text: "", onChange(_text: string, edit: TextEdit) { edits.push(edit); } };
  const direct = new NSTextView(props);
  const [current, update] = createSignal<{ text: string; reset?: number }>({ text: "" });
  const a = mount(direct);
  const b = react(<Editor {...props} />);
  const c = solid(() => SolidEditor({ ...props, get text() { return current().text; },
    get reset() { return current().reset; } }));
  function write(text: string, reset?: number) {
    batch(() => { if (reset) direct.replace(text); else direct.string = text; });
    expect(direct.string).toBe(text);
    b.render(<Editor {...props} text={text} reset={reset} />);
    update({ text, reset });
    expect(a.packets).toEqual(b.packets);
    expect(b.packets).toEqual(c.packets);
  }
  try {
    for (const host of [a,b,c]) {
      const node = host.nodes("native")[0];
      host.send(node, "native", change("A"), 1);
      host.send(node, "native", change("A🌊"), 2);
      host.send(node, "native", change("late"), 1);
      host.send(node, "native", change("duplicate"), 2);
      expect(host.errors).toEqual([]);
    }
    expect(edits.map(e => e.revision)).toEqual([1,2,1,2,1,2]);
    expect(edits.map(e => e.isCurrent())).toEqual([false,true,false,true,false,true]);
    write("A🌊");
    const config = () => JSON.parse(String(a.nodes("native")[0].props.nativeConfig));
    expect(config()).toMatchObject({ text: "A🌊", editSequence: 2 });
    write("A🌊", 1);
    expect(config()).toMatchObject({ text: "A🌊", editSequence: 2, reset: 1 });
    expect(edits.every(e => !e.isCurrent())).toBe(true);
  } finally { for (const host of [a,b,c]) host.unmount(); }
});

test("out-of-order promises cannot replace a newer query after reset, detach or unmount", async () => {
  const pending = new Map<number, ReturnType<typeof Promise.withResolvers<string>>>();
  const writes: string[] = [];
  let latest!: TextEdit, submitted = "";
  const field = new NSSearchField({
    onSubmit(value) { submitted = value; },
    async onChange(value, edit) {
      latest = edit;
      field.set({ value });
      const result = Promise.withResolvers<string>();
      pending.set(edit.revision, result);
      const found = await result.promise;
      if (edit.isCurrent()) writes.push(found);
    },
  });
  const root = column([field]);
  const host = mount(root);
  const node = () => host.nodes("native").find(n => n.id === field.handle)!;
  function send(text: string, revision: number) { host.send(node(), "native", change(text), revision); }
  try {
    send("a", 1);
    send("ab", 2);
    host.send(node(), "native", '{"name":"onSubmit","value":"ab"}');
    expect(submitted).toBe("ab");
    expect(latest.isCurrent()).toBe(true);
    pending.get(2)!.resolve("current");
    pending.get(1)!.resolve("old");
    await Promise.resolve();
    expect(writes).toEqual(["current"]);
    send("abc", 3);
    field.replace("");
    expect(latest.isCurrent()).toBe(false);
    pending.get(3)!.resolve("reset");
    send("d", 4);
    const detached = latest;
    batch(() => {
      root.setChildren([]);
      expect(detached.isCurrent()).toBe(false);
      root.setChildren([field]);
    });
    pending.get(4)!.resolve("detached");
    send("e", 1);
    expect(detached.isCurrent()).toBe(false);
    expect(latest.revision).toBe(1);
    expect(latest.isCurrent()).toBe(true);
    expect(host.errors).toEqual([]);
  } finally { host.unmount(); }
  expect(latest.isCurrent()).toBe(false);
  pending.get(1)!.resolve("unmounted");
  await Promise.resolve();
  expect(writes).toEqual(["current"]);
});

test("an invalid payload does not consume an edit number", () => {
  const messages: string[] = [];
  const host = mount(new NSSearchField({ onChange: text => { messages.push(text); } }));
  const field = host.nodes("native")[0];
  try {
    expect(() => host.send(field, "native", '{"name":"onChange","value":false}', 7)).toThrow("event value");
    for (const revision of [0,-1,1.5,NaN]) host.send(field, "native", change("invalid"), revision);
    host.send(field, "native", change("ok"), 1);
    expect(messages).toEqual(["ok"]);
  } finally { host.unmount(); }
});
