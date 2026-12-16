import { expect, test } from "bun:test";
import { batch, createViewRoot, defineNativeView, encodeCommand, ModuleView, type NativeHandle } from "@foreign-views/core";
import { nativeComponent as reactComponent } from "@foreign-views/react";
import { nativeComponent as solidComponent } from "@foreign-views/solid";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { createRef } from "react";
import { changes } from "../src/inspect/changes";

const spec = defineNativeView({
  name: "tests.meter@1", props: { limit: "integer" }, events: {},
  commands: { increment: "integer", reset: "void", announce: "string" },
});
type Handle = NativeHandle<typeof spec>;
const Meter = reactComponent(spec), SolidMeter = solidComponent(spec);

test("native commands validate names, values, arity and UTF-8 size at both boundaries", () => {
  const v = new ModuleView(spec, { limit: 10 });
  expect(() => v.command("reset")).toThrow("mounted");
  const host = createViewRoot(() => {});
  host.render(v);
  try {
    // @ts-expect-error unknown name
    expect(() => v.command("missing")).toThrow("Unknown command");
    // @ts-expect-error reset takes no value
    expect(() => v.command("reset", undefined)).toThrow("expected void");
    // @ts-expect-error increment takes a value
    expect(() => v.command("increment")).toThrow("expected integer");
    // @ts-expect-error arguments must match the selected command
    expect(() => v.command("increment", "two")).toThrow("expected integer");
    expect(() => v.command("increment", 3.1)).toThrow("expected integer");
    expect(() => v.command("announce", "⭐".repeat(22000))).toThrow("64 KiB");
    expect(() => encodeCommand(spec, "constructor", [])).toThrow("Unknown command");
  } finally { host.unmount(); }
});

function play(v: Pick<Handle, "command">) {
  v.command("increment", 3);
  v.command("increment", 3);
  v.command("reset");
  v.command("announce", "private");
}

test("both JSX refs and plain views preserve order and repeats without persisting arguments", () => {
  const ref = createRef<Handle>();
  let solidRef!: Handle;
  const a = react(<Meter ref={ref} limit={12} />);
  const b = solid(() => SolidMeter({ limit: 12, ref: h => { solidRef = h; } }));
  const packets: Uint8Array[] = [];
  const c = createViewRoot(p => { packets.push(p.slice()); });
  const view = new ModuleView(spec, { limit: 12 });
  c.render(view);
  const first = ref.current!;
  try {
    batch(() => { play(first); play(solidRef); play(view); });
    expect(packets.length).toBe(2);
    expect(a.packets).toEqual(packets);
    expect(b.packets).toEqual(packets);
    expect(changes(packets[1])).toEqual(Array(4).fill({ id: first.id, op: "invoke", keys: [] }));
    expect(c.tree.mounted.get(first.id)?.props).not.toHaveProperty("commands");
    first.command("reset");
    a.render(<Meter key="new" ref={ref} limit={12} />);
    expect(ref.current!.id).not.toBe(first.id);
    expect(() => first.command("reset")).toThrow("mounted");
    expect(changes(a.packets[2]).map(c => c.op)).not.toContain("invoke");
    view.command("reset");
    c.unmount();
    c.render(view);
    expect(view.handle).not.toBe(first.id);
    expect(packets.slice(2).flatMap(changes).some(c => c.op === "invoke")).toBe(false);
  } finally { a.unmount(); b.unmount(); c.unmount(); }
  expect(() => solidRef.command("reset")).toThrow("mounted");
  expect(() => view.command("reset")).toThrow("mounted");
});

test("a rejected batch retries only durable state and never repeats an effect", async () => {
  const packets: Uint8Array[] = [];
  const errors: unknown[] = [];
  const host = createViewRoot(packet => {
    packets.push(packet.slice());
    if (packets.length === 2) throw Error("rejected");
  }, error => errors.push(error));
  const view = new ModuleView(spec, { limit: 5 });
  host.render(view);
  try {
    batch(() => { view.command("reset"); view.set({ limit: 6 }); });
    expect(errors).toHaveLength(1);
    expect(changes(packets[1]).map(c => c.op)).toEqual(["patch", "invoke"]);
    host.tree.flush();
    expect(changes(packets[2]).map(c => c.op)).toEqual(["patch"]);
    view.command("reset");
    await Promise.resolve();
    expect(changes(packets[3]).map(c => c.op)).toEqual(["invoke"]);
    host.tree.flush();
    expect(packets).toHaveLength(4);
  } finally { host.unmount(); }
});
