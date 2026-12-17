import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { starter } from "../../tools/starters/starter";
import FirstApp from "../src/guides/first-app";

const $ = load(renderToStaticMarkup(createElement(FirstApp)));

test("each starter tab matches its generated entry, state and button lookup", () => {
  const edits = $("#edit-counter").nextUntil("h2");
  for (const adapter of ["appkit", "react", "solid"] as const) {
    const tab = $("#starter-" + adapter);
    const [create, enter, ...commands] = tab.find("pre code").text().split("\n");
    expect(create).toBe("bun run create-app ../MyCounter --" + adapter);
    expect(enter).toBe("cd ../MyCounter");
    expect(commands).toEqual(["bun install --ignore-scripts", "bun run check", "bun run dev"]);

    const files: Record<string, string> = starter(adapter, "MyCounter");
    const entry = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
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

test("the Quick start edit matches Mail’s live menu and both headless test lookups", async () => {
  const QuickStart = (await import("../src/guides/quickstart")).default;
  const guide = load(renderToStaticMarkup(createElement(QuickStart)));
  const source = await Bun.file(new URL("../../apps/mail/src/Mailboxes.tsx", import.meta.url)).text();
  const tests = await Bun.file(new URL("../../apps/mail/tests/App.test.tsx", import.meta.url)).text();
  const edit = guide("#edit-mail-menu").nextUntil("h2");
  const check = guide("#test-mail-menu").nextUntil("h2");
  expect(guide("#open-mail").nextUntil("h2").find("pre code").text().split("\n").at(-1)).toBe("bun run dev mail");
  expect(source.match(/label="Open Mailbox"/g)).toHaveLength(1);
  expect(tests.match(/menuItem\(\w+, "Open Mailbox"\)/g)).toHaveLength(2);
  expect(edit.find("pre code").text()).toContain('<Button label="Open Mailbox"');
  expect(edit.text()).toContain("Open Folder");
  expect(check.text()).toContain("Open Folder");
  expect(check.find("pre code").text()).toBe("bun test ./apps/mail/tests");
});

test("Mail excerpts show just the source filename and copy the original JSX", async () => {
  const QuickStart = (await import("../src/guides/quickstart")).default;
  const Mail = (await import("../src/guides/mail")).default;
  const { menu, search } = await import("../src/generated/library.json");
  for (const [Page, excerpts] of [[QuickStart, [menu]], [Mail, [menu, search]]] as const) {
    const guide = load(renderToStaticMarkup(createElement(Page)));
    const blocks = guide('pre[data-excerpt="true"]');
    expect(blocks).toHaveLength(excerpts.length);
    excerpts.forEach(({ file, code }, index) => {
      const snippet = blocks.eq(index).closest(".snippet");
      expect(snippet.find(".filename").text()).toBe(file);
      expect(snippet.find(".file-label").attr("title")).toBe(file);
      expect(snippet.find(".copy").attr("aria-label")).toBe("Copy " + file);
      expect(snippet.find("pre code").text()).toBe(code);
    });
  }
});
