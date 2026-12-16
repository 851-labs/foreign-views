import { expect, test } from "bun:test";
import { Button } from "@foreign-views/react";
import { mount as mountReact } from "@foreign-views/react/testing";
import { Button as SolidButton } from "@foreign-views/solid";
import { mount as mountSolid } from "@foreign-views/solid/testing";

test("a control from another renderer cannot target a matching local ID", () => {
  const presses: string[] = [];
  const react = mountReact(<Button label="Go" onPress={() => presses.push("React")} />);
  const solid = mountSolid(() => SolidButton({ label: "Go", onPress: () => presses.push("Solid") }));
  try {
    const button = react.control("Go");
    expect(button.id).toBe(solid.control("Go").id);
    expect(() => solid.send(button, "press")).toThrow("different test root");
    solid.send("Go", "press");
    react.send(button, "press");
    expect(presses).toEqual(["Solid", "React"]);
    expect(react.errors).toEqual([]);
    expect(solid.errors).toEqual([]);
  } finally {
    solid.unmount();
    react.unmount();
  }
});
