import { expect, test } from "bun:test";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { HighlightedCode, Snippet, SnippetTabs } from "../src/components/Snippet";

test("one tab strip identifies both source panels and the active copy action before hydration", () => {
  const tabs = [
    { label: "React", file: "Import", code: 'import { Button } from "@foreign-views/swiftui/react";' },
    { label: "Solid", file: "Import", code: 'import { Button } from "@foreign-views/swiftui/solid";' },
  ];
  const $ = load(renderToStaticMarkup(<SnippetTabs label="Import renderer" prefix="import"
    tabs={tabs} active={1} onSelect={() => {}} />));
  expect($(".filename")).toHaveLength(1);
  expect($(".filename [role=tablist]").attr("aria-label")).toBe("Import renderer");
  expect($(".copy")).toHaveLength(1);
  expect($(".copy").attr("aria-label")).toBe("Copy Solid import");
  expect($("[role=tab][aria-selected=true]").text()).toBe("Solid");
  for (const { label, code } of tabs) {
    const id = "import-" + label.toLowerCase();
    expect($("#" + id + "-tab").attr("aria-controls")).toBe(id);
    const panel = $("#" + id);
    expect(panel.attr("aria-labelledby")).toBe(id + "-tab");
    expect(panel.attr("data-markdown-label")).toBe(label);
    expect(panel.find("pre code").text()).toBe(code);
  }
});

test("JSX keeps the source intact and separates tags, attributes, strings and expressions", () => {
  const source = '<body>\n  <div className="root">\n    {children}\n  </div>\n</body>';
  const $ = load(renderToStaticMarkup(<Snippet file="layout.tsx">{source}</Snippet>));
  expect($(".filename").text()).toBe("layout.tsx");
  expect($(".copy").attr("aria-label")).toBe("Copy layout.tsx");
  expect($('pre[data-file="layout.tsx"] > code').text()).toBe(source);
  expect($(".tok-tag").toArray().map(el => $(el).text())).toEqual(["body", "div", "div", "body"]);
  expect($(".tok-attribute").text()).toBe("className");
  expect($(".tok-operator").text()).toBe("=");
  expect($(".tok-string").text()).toBe('"root"');
  expect($(".tok-value").text()).toBe("children");
});

test("JSX highlights nested expressions without treating labels or markup as HTML", () => {
  const source = '<><Text>Don’t import here</Text><Action onPress={() => mark("a > b")}>' +
    '{ready && <Text>Open</Text>}</Action><script>alert(1)</script></>';
  const $ = load(renderToStaticMarkup(<Snippet file="React">{source}</Snippet>));
  expect($("pre").text()).toBe(source);
  expect($("script, .tok-keyword")).toHaveLength(0);
  expect($(".tok-tag").text()).toBe("TextTextActionTextTextActionscriptscript");
  expect($(".tok-string").text()).toBe('"a > b"');
});

test("terminal chrome stays outside the command, preserving URLs, newlines and indentation", () => {
  const source = "git clone https://github.com/851-labs/foreign-views.git\ncd foreign-views\n  bun run dev mail --inspect\n";
  const $ = load(renderToStaticMarkup(<Snippet>{source}</Snippet>));
  expect($(".shell .filename").text()).toBe("Terminal");
  expect($(".shell .copy").attr("aria-label")).toBe("Copy command");
  expect($(".shell pre").attr("data-file")).toBeUndefined();
  expect($(".shell pre code").text()).toBe(source);
  expect($(".tok-command").text()).toBe("clonecdrun");
  expect($(".tok-attribute").text()).toBe("--inspect");
  expect($(".tok-comment")).toHaveLength(0);
});

test("explicit languages override titles and signatures retain their original text", () => {
  const swift = '@MainActor\nstruct Label: View {\n  var title = "Swift" // title\n}';
  const json = '{"label": "A \\"quote\\"", "active": true, "count": 4}';
  const signature = "onExpandedChange?: (expanded: boolean) => void";
  const $ = load(renderToStaticMarkup(<>
    <Snippet file="A window" language="swift">{swift}</Snippet>
    <Snippet file="Settings" language="json">{json}</Snippet>
    <pre className="signature"><HighlightedCode language="ts">{signature}</HighlightedCode></pre>
  </>));
  expect($("pre").toArray().map(el => $(el).text())).toEqual([swift, json, signature]);
  expect($(".tok-comment").text()).toBe("// title");
  expect($('[data-file="Settings"] .tok-attribute').text()).toBe('"label""active""count"');
  expect($(".signature .tok-type").text()).toBe("booleanvoid");

  const unnamed = load(renderToStaticMarkup(<Snippet language="swift">{swift}</Snippet>));
  expect(unnamed(".file-label").text()).toBe("Swift");
  expect(unnamed(".copy").attr("aria-label")).toBe("Copy Swift");
});
