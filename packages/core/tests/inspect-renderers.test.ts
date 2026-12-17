import { test, expect } from "bun:test";
import { createElement, useState } from "react";
import { createRoot as reactRoot } from "@foreign-views/react";
import { TextField as ReactField } from "@foreign-views/swiftui/react";
import { createComponent, createRoot as solidRoot } from "@foreign-views/solid";
import { TextField as SolidField } from "@foreign-views/swiftui/solid";
import { createSignal } from "@foreign-views/solid/client";
import { monitor } from "../src/inspect/monitor";
import { changes } from "../src/inspect/changes";

for (const renderer of ["react", "solid"]) {
  test(renderer + " inspector respects controlled input, handler replacement and native patching", () => {
    let submitted = "";
    const packets: Uint8Array[] = [];
    const submit = (packet: Uint8Array) => { packets.push(packet.slice()); };
    function ReactForm() {
      const [value, set] = useState("");
      return createElement(ReactField, {
        label: "Name", value, onChange: s => set(s.trim()), onSubmit: () => { submitted = value; },
      });
    }
    function SolidForm() {
      const [value, set] = createSignal("");
      return createComponent(SolidField, {
        label: "Name", get value() { return value(); },
        onChange: s => set(s.trim()), onSubmit: () => { submitted = value(); },
      });
    }
    const root = renderer === "react" ? reactRoot(submit) : solidRoot(submit);
    const stats = monitor({ renderer, tree: root.tree, dispatch: root.dispatch }, true, false);
    root.tree.onCommit = stats.commit;
    try {
      if (renderer === "react") (root as ReturnType<typeof reactRoot>).render(createElement(ReactForm));
      else (root as ReturnType<typeof solidRoot>).render(SolidForm);
      const id = root.tree.root.children[0].id;
      stats.query({ cmd: "text", id, value: " Ada  " });
      stats.query({ cmd: "submit", id });
      expect(submitted).toBe("Ada");
      expect(changes(packets[1])).toEqual([{ id, op: "patch", keys: ["text"] }]);
      stats.query({ cmd: "text", id, value: "Ada " });
      expect(packets).toHaveLength(2);
      expect(stats.query({ cmd: "info" })).toMatchObject({ commits: 2, renderer, nodes: 1 });
    } finally { root.unmount(); }
  });
}
