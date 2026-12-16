import { expect, test } from "bun:test";
import { batch, NSButton, row } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { Text, VStack, Button, modify } from "@foreign-views/swiftui";

test("padding and paint retain their order and repeated scopes", () => {
  const a = new Text("Hello").padding(8).background(0x112233).padding(4);
  const b = new Text("Hello").background(0x112233).padding(8);
  const app = mount(new VStack([a,b]));
  try {
    const [first,second] = app.nodes("vstack")[0].children;
    expect(first.props.insetX).toBe(4);
    expect(first.children[0].props.background).toBe(0x112233);
    expect(first.children[0].children[0].props.insetX).toBe(8);
    expect(second.props.insetX).toBe(8);
    expect(second.children[0].props.background).toBe(0x112233);
    expect(app.labels()).toEqual(["Hello","Hello"]);
  } finally { app.unmount(); }
});

test("an AppKit root hosts a SwiftUI stack that can contain AppKit controls", () => {
  const value = new Text("0");
  const control = new NSButton({ title: "Increase", onPress: () => value.setText("1") });
  const reset = new Button({ label: "Reset", onPress: () => value.setText("0") });
  const app = mount(row([new VStack([value, modify(control, { opacity: .7 }), reset])]));
  try {
    const original = app.nodes().map(n => n.id);
    app.send(app.tree.mounted.get(control.handle!)!, "native", '{"name":"onPress"}');
    expect(app.labels()).toEqual(["1"]);
    app.send("Reset", "press");
    expect(app.labels()).toEqual(["0"]);
    batch(() => value.setText("0"));
    expect(app.nodes().map(n => n.id)).toEqual(original);
    expect(app.packets.length).toBe(3);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
