import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { starter } from "../../tools/starters/starter";
import QuickStart from "../src/guides/quickstart";
import Mail from "../src/guides/mail";
import ReactGuide from "../src/guides/react";
import SolidGuide from "../src/guides/solid";
import { menu, search } from "../src/generated/library.json";

const $ = load(renderToStaticMarkup(createElement(QuickStart)));
const mail = load(renderToStaticMarkup(createElement(Mail)));

test("each starter tab copies one complete checkout-to-project command sequence", () => {
  expect($("article#quickstart h1").text()).toBe("Your first app");
  expect($("#requirements").text()).toContain("macOS 26");
  expect($("[role=tab]").toArray().map(tab => $(tab).text())).toEqual(["TypeScript", "React", "Solid"]);
  expect($("[role=tab][aria-selected=true]").attr("data-renderer")).toBe("appkit");
  expect($('[data-section="new-project"] .copy')).toHaveLength(1);
  for (const adapter of ["appkit", "react", "solid"]) {
    const id = "starter-" + adapter;
    expect($("[data-renderer=" + adapter + "]").attr("aria-controls")).toBe(id);
    expect($("#" + id + " pre code").text().split("\n")).toEqual([
      "git clone https://github.com/851-labs/foreign-views.git",
      "cd foreign-views",
      "bun install --frozen-lockfile --ignore-scripts",
      "bun run create-app ../MyCounter --" + adapter,
      "",
      "cd ../MyCounter",
      "bun install --ignore-scripts",
      "bun run check",
      "bun run dev",
    ]);
  }
});

test("the counter preview and edit exercise match each generated entry and button lookup", () => {
  const preview = $("[data-counter-preview][data-markdown-ignore]");
  expect(preview.find('output[aria-label="Count"]').text()).toBe("0");
  expect(preview.find("button").text()).toBe("Add one");
  const edits = $("#edit-counter").nextUntil("h2");
  for (const adapter of ["appkit", "react", "solid"] as const) {
    const files: Record<string, string> = starter(adapter, "MyCounter");
    const entry = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
    const state = { appkit: "createHotState", react: "useHotState", solid: "createHotSignal" }[adapter];
    expect($(".counter-exercise code").toArray().map(node => $(node).text())).toContain(entry);
    expect(edits.text()).toContain(state);
    expect(files[entry]).toContain(state + '("count", 0)');
    expect(files[entry]).toContain('title: "MyCounter"');
    expect(files[entry].match(/Add one/g)).toHaveLength(1);
    // The test uses the caption both in its title and to dispatch the press.
    expect(files["tests/App.test.ts"].match(/Add one/g)).toHaveLength(2);
  }
  expect(edits.text()).toContain("Add one");
  expect(edits.text()).toContain("Increment");
  expect(edits.text()).toContain("tests/App.test.ts");
  expect(edits.find("pre code").text()).toBe("bun run check");
  expect($("#bundle-counter").nextUntil("h2").find("pre code").text()).toBe(
    "bun run build &&\n  codesign --verify --deep --verbose=2 dist/MyCounter.app &&\n  open dist/MyCounter.app");
});

test("the JSX counter guides and starters use the same SwiftUI controls", () => {
  for (const [renderer, guide, file] of [
    ["react", ReactGuide, "Counter.tsx"],
    ["solid", SolidGuide, "SolidCounter.tsx"],
  ] as const) {
    const page = load(renderToStaticMarkup(createElement(guide)));
    const sample = page(`pre[data-file="${file}"] code`).text();
    const files: Record<string, string> = starter(renderer, "MyCounter");
    const toolkit = `from "@foreign-views/swiftui/${renderer}"`;
    expect(sample).toContain(toolkit);
    expect(files["src/App.tsx"]).toContain(toolkit);
    expect(files["src/App.tsx"]).toContain(`from "@foreign-views/${renderer}"`);
  }
});

test("Sidebars & menus matches Mail’s live menu and both headless test lookups", async () => {
  const source = await Bun.file(new URL("../../apps/mail/src/Mailboxes.tsx", import.meta.url)).text();
  const tests = await Bun.file(new URL("../../apps/mail/tests/App.test.tsx", import.meta.url)).text();
  const edit = mail("#edit-mail-menu").nextUntil("h2");
  const check = mail("#test-mail-menu").nextUntil("h2");
  expect(edit.find("pre code").first().text()).toBe("bun run dev mail");
  expect(source.match(/label="Open Mailbox"/g)).toHaveLength(1);
  expect(tests.match(/menuItem\(\w+, "Open Mailbox"\)/g)).toHaveLength(2);
  expect(edit.find("pre code").text()).toContain('<Button label="Open Mailbox"');
  expect(edit.text()).toContain("Open Folder");
  expect(check.text()).toContain("Open Folder");
  expect(check.find("pre code").text()).toBe("bun test ./apps/mail/tests");
});

test("Mail excerpts show just the source filename and copy the original JSX", () => {
  const blocks = mail('pre[data-excerpt="true"]');
  const excerpts = [menu, search];
  expect(blocks).toHaveLength(excerpts.length);
  excerpts.forEach(({ file, code }, index) => {
    const snippet = blocks.eq(index).closest(".snippet");
    expect(snippet.find(".filename").text()).toBe(file);
    expect(snippet.find(".file-label").attr("title")).toBe(file);
    expect(snippet.find(".copy").attr("aria-label")).toBe("Copy " + file);
    expect(snippet.find("pre code").text()).toBe(code);
  });
});
