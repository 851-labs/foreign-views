import { expect, test } from "bun:test";
import { defineNativeView, nativeSlot, orderedSlots, SlottedView } from "@foreign-views/core";
import { batch, column } from "@foreign-views/appkit";
import { Text as Label } from "@foreign-views/swiftui";
import { mount } from "@foreign-views/appkit/testing";
import { nativeComponent as reactComponent } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
import { nativeComponent as solidComponent } from "@foreign-views/solid";
import { Text as SolidText } from "@foreign-views/swiftui/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { createSignal } from "@foreign-views/solid/client";

const spec = defineNativeView({
  name: "test.panel@1", props: {}, events: {}, children: true, slots: ["label", "detail"],
});
const Panel = reactComponent(spec), SolidPanel = solidComponent(spec);

test("a malformed slot assignment cannot claim part of another view tree", () => {
  const first = new Label("Label"), owned = new Label("Owned");
  column([owned]);
  expect(() => new SlottedView(spec, {}, { label: first, detail: owned })).toThrow("unattached");
  expect(() => new SlottedView(spec, {}, { label: first, detail: first })).toThrow("two slots");
  for (const invalid of [null, {}, [], { label: first }, { label: first, detail: false },
    { label: first, detail: null }, { ...{ label: first }, extra: first }, Object.create({ label: first, detail: owned })])
    expect(() => orderedSlots(spec, invalid)).toThrow();
  expect(() => orderedSlots(spec, {}, first)).toThrow("instead of children");
  const detail = new Label("Detail");
  const card = new SlottedView(spec, {}, { detail, label: first });
  const app = mount(card);
  try {
    expect(card.children.map(c => (c.props as { name: string }).name)).toEqual(["label", "detail"]);
    const groups = card.children.map(c => c.handle), id = detail.handle;
    expect(() => card.setSlot("label", detail)).toThrow("Detach");
    expect(() => card.setChildren([detail, first])).toThrow("setSlot");
    batch(() => card.setSlot("label", new Label("Updated")));
    expect(card.children.map(c => c.handle)).toEqual(groups);
    expect(detail.handle).toBe(id);
    expect(first.handle).toBeUndefined();
    expect(app.nodes("native").filter(n => n.props.nativeType === nativeSlot.name)).toHaveLength(2);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("changing the number of descendants in a named group does not move its sibling", () => {
  const card = (many: boolean) => <Panel slots={{
    label: many ? <><Text>One</Text><Text>Two</Text></> : <></>,
    detail: <Text>Stable</Text>,
  }} />;
  const a = react(card(true));
  const [many, setMany] = createSignal(true);
  const b = solid(() => {
    const detail = SolidText({ children: "Stable" });
    return SolidPanel({ get slots() {
      return { label: many() ? [SolidText({ children: "One" }), SolidText({ children: "Two" })] : [], detail };
    } });
  });
  try {
    const groups = [a,b].map(host => host.nodes("native").find(n => n.props.nativeType === spec.name)!.children);
    const stable = groups.map(pair => pair[1].children[0]);
    for (const next of [true, false, true]) {
      a.render(card(next));
      setMany(next);
      for (const [index, host] of [a,b].entries()) {
        const panel = host.nodes("native").find(n => n.props.nativeType === spec.name)!;
        expect(panel.children.map(n => n.id)).toEqual(groups[index].map(n => n.id));
        expect(panel.children[0].children.map(n => n.props.text)).toEqual(next ? ["One","Two"] : []);
        expect(panel.children[1].children[0]).toBe(stable[index]);
        expect(stable[index].props.text).toBe("Stable");
        expect(host.errors).toEqual([]);
      }
    }
  } finally { a.unmount(); b.unmount(); }
});

// The public signatures are checked by tsc along with these runtime tests.
if (false) {
  // @ts-expect-error detail is required
  <Panel slots={{ label: <Text /> }} />;
  // @ts-expect-error named slots exclude unnamed children
  <Panel slots={{ label: <Text />, detail: <Text /> }}><Text /></Panel>;
  // @ts-expect-error an unknown key is invalid in Solid too
  SolidPanel({ slots: { label: "a", detail: "b", footer: "c" } });
  // @ts-expect-error detail is required
  new SlottedView(spec, {}, { label: new Label("A") });
  const card = new SlottedView(spec, {}, { label: new Label("A"), detail: new Label("B") });
  // @ts-expect-error no such key
  card.setSlot("other", new Label("C"));
}
