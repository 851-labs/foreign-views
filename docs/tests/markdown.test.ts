import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { articleElements, markdownAssets } from "../scripts/markdown";
import { ActiveHash } from "../src/components/GuideLink";
import { apps } from "../src/apps-data";
import { articleMarkdown, pageMarkdown } from "../src/markdown";
import { articles } from "../src/registry";
import { href, pages } from "../src/navigation";
import { groups } from "../src/reference/groups";
import { home, markdownPath, origin } from "../src/site";

function convert(html: string, page = home) {
  return articleMarkdown(articleElements(html)[0], page);
}

async function render(id: string) {
  const { default: Page } = await articles.get(id)!();
  return renderToStaticMarkup(createElement(Page));
}

test("canonical links work for offline hashes, nested API anchors and screenshot data URIs", () => {
  const markdown = convert(`<article>
    <nav>Breadcrumb</nav><h1>Read this</h1><p><a href="#setup">Setup</a>, <a href="#mail-guide">Mail</a>
    and <a href="#api-packages-core--View--set">set</a>. <a href="/api/components#section-layout">API</a></p>
    <a href="https://example.org/a(b)">Docs <span aria-hidden="true">↗</span></a>
    <figure><button aria-label="Enlarge"><img alt="Inbox [selected]" src="data:image/png;base64,never-copy"
      data-markdown-src="/media/mail-inbox.png"></button></figure>
    <div data-markdown-ignore>View Markdown</div><form><input>Filter</form><button>Copy</button>
    <p><a href="javascript:void(0)">Unlinked</a></p></article>`);
  expect(markdown).toStartWith("# Read this\n\n<" + origin + "/>");
  expect(markdown).toContain("[Setup](" + origin + href("setup") + "), [Mail](" + origin + "/mail)");
  expect(markdown).toContain("[set](" + origin + "/api/packages/core#View--set)");
  expect(markdown).toContain("[API](" + origin + "/api/components#section-layout)");
  expect(markdown).toContain("[Docs](https://example.org/a%28b%29)");
  expect(markdown).toContain("![Inbox \\[selected\\]](https://raw.githubusercontent.com/851-labs/foreign-views/main/docs/media/mail-inbox.png)");
  expect(markdown).toContain("Unlinked");
  expect(markdown).not.toMatch(/javascript:|data:image|Enlarge|View Markdown|Breadcrumb|Filter|Copy|↗/);
});

test("nested lists, definitions and tables stay distinct from adjacent prose", () => {
  const markdown = convert(`<article><h1>Commands</h1>
    <ol start="3"><li>Visit <strong>Settings</strong><ul><li>Press <kbd>⌘ K</kbd></li></ul></li>
    <li>Run <code>hello&#96;world</code>.</li></ol>
    <dl><dt>Source</dt><dd>Choose a <em>file</em>.</dd></dl>
    <table><thead><tr><th>Name</th><th>Type</th></tr></thead>
    <tbody><tr><td>A | B</td><td><code>T | U</code><br>optional</td></tr></tbody></table>
    <details><summary>More</summary><p>Inside closed details.</p></details></article>`);
  expect(markdown).toContain("3. Visit **Settings**");
  expect(markdown).toContain("   - Press `⌘ K`\n4. Run ``hello`world``.");
  expect(markdown).toContain("- **Source** — Choose a *file*.");
  expect(markdown).toContain("| Name | Type |\n| --- | --- |\n| A \\| B | `T \\| U`<br>optional |");
  expect(markdown).toContain("**More**\n\nInside closed details.");
});

test("fences survive embedded backticks and preserve blank lines, indentation and highlighting", () => {
  const markdown = convert(`<article><h1>Code</h1><div class="snippet"><div class="filename">Test.tsx</div>
    <pre data-file="Test.tsx"><code><span>const</span> marker = "&#96;&#96;&#96;";


  render(&lt;Example /&gt;);
</code></pre><button>Copied</button></div>
    <div class="api-example" data-language="swift"><div class="snippet">
    <pre data-file="Use the host"><code>import ForeignViewsEmbedded</code></pre></div></div></article>`);
  expect(markdown).toContain("`Test.tsx`\n\n````tsx\nconst marker = \"```\";\n\n\n  render(<Example />);\n````\n");
  expect(markdown).toContain("**Use the host**\n\n```swift\nimport ForeignViewsEmbedded\n```");
  expect(markdown.match(/Test\.tsx/g)).toHaveLength(1);
  expect(markdown).not.toContain("Copied");
});

test("the starter includes all three command sequences and links to each renderer guide", async () => {
  const counter = convert(await render(home));
  expect(counter).toStartWith("# Your first app\n");
  for (const [id, label, command] of [
    ["appkit", "TypeScript", "AppKitCounter.ts"], ["react", "React", "Counter.tsx"], ["solid", "Solid", "--solid SolidCounter.tsx"],
  ]) {
    expect(counter).toContain("### " + label);
    expect(counter).toContain("bun run create-app ../MyCounter --" + id);
    expect(counter).toContain("(" + origin + "/" + id + ")");
    const guide = convert(await render(id), id);
    expect(guide).toContain("```sh\nbun run dev " + command);
    expect(guide).toContain("(" + origin + "/#starter-" + id + ")");
  }
  expect(counter).not.toContain("bun run dev mail");
});

test("reference articles include every walkthrough step even when its panel is hidden", async () => {
  const sidebar = "api-components-sidebar-item";
  const docs = convert(await render(sidebar), sidebar);
  expect(docs).toContain("**React import**");
  expect(docs).toContain("**Solid import**");
  expect(docs).toContain("**Step 5 of 5**");
  expect(docs).toContain("**Clear the filter.**");
  expect(docs).toContain("library-filtered.png");
  expect(docs).not.toMatch(/Walkthrough controls|Previous|Replay/);
});

test("a package includes collapsed members with qualified headings and source links", async () => {
  const id = "api-packages-core";
  const docs = convert(await render(id), id);
  expect(docs).toContain("### View\n");
  expect(docs).toContain("#### View.set\n");
  expect(docs).toContain("```ts\nset(patch: Partial<P>)");
  expect(docs).toContain("[Source](https://github.com/851-labs/foreign-views/blob/main/packages/core/");
  expect(docs).not.toMatch(/View\.View|Find on this page|Jump to a member/);
});

test("the sidebar guide includes the Mail menu exercise and links to the complete example", async () => {
  const docs = convert(await render("mail-guide"), "mail-guide");
  expect(docs).toContain("bun run dev mail");
  expect(docs).toContain("https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/Mailboxes.tsx#L");
  expect(docs).toContain('<Menu variant="context"');
  expect(docs).toContain('<Button label="Open Mailbox"');
  expect(docs).toContain("(" + origin + "/apps#mail)");
  const apps = convert(await render("apps"), "apps");
  expect(apps).toContain("https://raw.githubusercontent.com/851-labs/foreign-views/main/docs/media/mail-appkit-window.jpg");
});

test("family indexes keep their topic headings and every detail link in Markdown", async () => {
  for (const family of groups) {
    const markdown = convert(await render(family.id), family.id);
    const headings = pages.get(family.id)!.headings;
    expect(headings.length).toBeGreaterThan(0);
    for (const { title } of headings) expect(markdown).toContain("## " + title + "\n");
    for (const page of pages.values()) {
      if (page.group === family.group) expect(markdown).toContain("(" + origin + href(page.id) + ")");
    }
  }
});

test("copying a focused example includes its own title, direct link and walkthrough", async () => {
  const { default: Examples } = await articles.get("apps")!();
  function copy(hash: string) {
    const html = renderToStaticMarkup(createElement(ActiveHash.Provider, { value: hash }, createElement(Examples)));
    return pageMarkdown(articleElements(html)[0], "apps");
  }
  for (const app of apps) {
    const markdown = copy(app.id);
    expect(markdown).toStartWith("---\ntitle: " + JSON.stringify(app.name) +
      "\ndescription: " + JSON.stringify(app.description) + "\n---\n\n# " + app.name + "\n\n<" + origin + "/apps#" + app.id + ">");
    expect(markdown).toContain("apps/" + app.key + "/" + app.source);
    expect(markdown).toContain("bun run start " + app.key);
    if (app.runtimes.length > 1) expect(markdown).toContain("bun run build " + app.key + " --jsc --open");
    expect(markdown).not.toContain("bun run start --list");
    for (const { id, title } of app.headings) {
      expect(markdown).toContain("## " + title + "\n");
      expect(copy(id), id).toBe(markdown);
    }
  }
});

test("every registered article has its public URL and retains each labeled code sample in order", async () => {
  for (const id of articles.keys()) {
    const html = await render(id);
    const $ = load(html);
    const markdown = convert(html, id);
    expect(markdown, id).toStartWith("# ");
    expect(markdown, id).toContain("<" + origin + href(id) + ">");
    // Parse the result independently. A valid-looking fence can still be
    // swallowed by a list, table cell or unmatched fence above it.
    const output = load(Bun.markdown.html(markdown));
    expect(output("h1").length, id).toBe(1);
    expect(output("table").length, id).toBe($("article table").length);
    expect(output("img").length, id).toBe($("article figure img").length);
    const targets = output("a, img").toArray().map(node => node.attribs.href ?? node.attribs.src);
    expect(targets.filter(url => !/^https?:\/\//.test(url)), id).toEqual([]);
    const emitted = output('pre > code[class^="language-"]').toArray().map(code => output(code).text().replace(/\n$/, ""));
    const snippets = $("article pre").toArray().map(pre => $(pre).text().replace(/\n$/, ""));
    expect(emitted.length, id).toBe(snippets.length);
    expect(emitted.every((source, index) => source === snippets[index]), id).toBeTrue();
  }
}, 20_000);

test("static Markdown follows public URLs, with front matter and the same source as Copy page", async () => {
  const guides = [...pages.values()].filter(page => page.path !== "api" && !page.path.startsWith("api/"));
  const guideHTML = (await Promise.all(guides.map(page => render(page.id)))).join("");
  const files = await markdownAssets(guideHTML);
  expect(Object.keys(files).length).toBe(articles.size);
  expect(markdownPath(home)).toBe("/.md");
  for (const path of ["/quickstart.md", "/first-app.md", "/counter.md", "/frameworks.md", "/mail-guide.md"]) {
    expect(files[path], path).toBeUndefined();
  }
  for (const page of pages.values()) {
    const file = files[href(page.id) + ".md"];
    expect(file, page.id).toStartWith("---\ntitle: " + JSON.stringify(page.title) +
      "\ndescription: " + JSON.stringify(page.description) + "\n---\n\n# ");
    expect(file, page.id).toContain("<" + origin + href(page.id) + ">");
  }
  for (const [toolkit, slug, name] of [
    ["swiftui", "v-stack", "VStack"], ["appkit", "sidebar", "Sidebar"], ["metal", "metal-view", "MetalView"],
  ]) {
    const component = files["/api/components/" + slug + ".md"];
    for (const renderer of ["react", "solid"]) {
      const path = "/api/packages/" + toolkit + "/" + renderer;
      expect(component).toContain(`import { ${name} } from "@foreign-views/${toolkit}/${renderer}";`);
      expect(component).toContain("(" + origin + path + "#" + name + ")");
      expect(files[path + ".md"], path).toContain("### " + name + "\n");
    }
  }
  for (const [id, path] of [[home, "/.md"], ["mail-guide", "/mail.md"], ["apps", "/apps.md"], ["api", "/api.md"],
    ["api-components-text-field", "/api/components/text-field.md"], ["api-packages-core", "/api/packages/core.md"]]) {
    const [article] = articleElements(await render(id));
    expect(files[path], path).toBe(pageMarkdown(article, id));
  }
}, 20_000);
