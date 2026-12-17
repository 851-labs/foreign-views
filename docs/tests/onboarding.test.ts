import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { starter } from "../../tools/starter";
import Quickstart from "../src/guides/quickstart";

const $ = load(renderToStaticMarkup(createElement(Quickstart)));

test("each starter tab matches its generated entry, state and button lookup", () => {
  const edits = $("#edit-counter").nextUntil("h2");
  for (const adapter of ["appkit", "react", "solid"] as const) {
    const tab = $("#starter-" + adapter);
    const [create, enter, ...commands] = tab.find("pre code").text().split("\n");
    expect(create).toBe("bun run create-app ../MyCounter --" + adapter);
    expect(enter).toBe("cd ../MyCounter");
    expect(commands).toEqual(["bun install --ignore-scripts", "bun run check", "bun run dev"]);

    const files: Record<string, string> = starter(adapter, "MyCounter");
    const entry = adapter === "appkit" ? "App.ts" : "App.tsx";
    const state = { appkit: "createHotState", react: "useHotState", solid: "createHotSignal" }[adapter];
    expect(tab.text()).toContain(entry);
    expect(tab.text()).toContain(state);
    expect(files[entry]).toContain(state + '("count", 0)');
    expect(files[entry].match(/Add one/g)).toHaveLength(1);
    // The test uses the caption both in its title and to dispatch the press.
    expect(files["tests/App.test.ts"].match(/Add one/g)).toHaveLength(2);
  }
  expect(edits.text()).toContain("Add one");
  expect(edits.text()).toContain("tests/App.test.ts");
  expect(edits.find("pre code").text()).toBe("bun run check");
});
