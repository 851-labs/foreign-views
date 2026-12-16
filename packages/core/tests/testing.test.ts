import { expect, test } from "bun:test";
import { mountTestView } from "@foreign-views/core/testing";
import { HostTree } from "../tree";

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
