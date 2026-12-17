import { expect, test } from "bun:test";
import { mount as plain } from "@foreign-views/appkit/testing";
import * as SwiftUI from "@foreign-views/swiftui";
import { Text, VStack, Slider } from "@foreign-views/swiftui/react";
import { mount as react } from "@foreign-views/react/testing";
import * as Solid from "@foreign-views/swiftui/solid";
import { mount as solid } from "@foreign-views/solid/testing";

test("all adapters preserve named groups, decorative text and editable children independently", () => {
  const group = { accessibilityGroup: true, accessible: "Start color" };
  const decoration = { accessibilityHidden: true };
  const slider = { label: "Hue", value: 0.7, onChange() {} };
  const mounts = [
    () => plain(new SwiftUI.VStack([new SwiftUI.Text("70%", decoration), new SwiftUI.Slider(slider)], group)),
    () => react(<VStack {...group}><Text {...decoration}>70%</Text><Slider {...slider}/></VStack>),
    () => solid(() => Solid.VStack({ ...group, children: [Solid.Text({ children: "70%", ...decoration }), Solid.Slider(slider)] })),
  ];
  for (const mount of mounts) {
    const ui = mount();
    try {
      expect(ui.nodes("vstack")[0].sent).toMatchObject(group);
      expect(ui.nodes("text")[0].sent).toMatchObject(decoration);
      const track = ui.nodes("slider")[0].sent;
      expect(track.accessibilityHidden).toBeUndefined();
      expect(track.label).toBe("Hue");
      expect(ui.errors).toEqual([]);
    } finally { ui.unmount(); }
  }
});
