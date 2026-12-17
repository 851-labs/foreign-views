import { expect, test } from "bun:test";
import { mountTestView } from "@foreign-views/core/testing";
import { HostTree } from "../src/tree";
import { Button } from "@foreign-views/swiftui/react";
import { mount as mountReact } from "@foreign-views/react/testing";
import { Button as SolidButton } from "@foreign-views/swiftui/solid";
import { mount as mountSolid } from "@foreign-views/solid/testing";

for (const failure of ["throw", "report"]) {
  test("a failed test mount disposes its root on " + failure, () => {
    const error = new Error("initial render failed");
    let unmounts = 0;
    expect(() => mountTestView((submit, report) => ({
      tree: new HostTree(submit, report),
      render() {
        if (failure === "throw") throw error;
        report(error);
      },
      dispatch() {},
      unmount() { unmounts++; },
    }), null)).toThrow(error);
    expect(unmounts).toBe(1);
  });
}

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
