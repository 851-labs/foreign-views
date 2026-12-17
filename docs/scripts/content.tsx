import { strict as assert } from "node:assert";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio/slim";
import { prepareLibrary } from "../library/prepare";
import { apps } from "../src/apps-data";
import { guides } from "../src/guides";
import type { Heading } from "../src/navigation";
import type { Section } from "../src/search";
import { searchAliases } from "./search-aliases";

export function readSnippets($: ReturnType<typeof load>) {
  return $("pre").toArray().map(node => ({
    file: node.attribs["data-file"],
    excerpt: node.attribs["data-excerpt"] === "true",
    text: $(node).find("code").text(),
  }));
}

// Render the same components used by Start and the offline export. Derive
// sections, links, code and media from the rendered text, including tab panels.
export async function content(verify = false) {
  await prepareLibrary(verify);
  const pages = await Promise.all(guides.map(guide => guide.load()));
  // Navigation consumes this catalog. Render just the authored articles here
  // so a clean checkout can generate it before importing the site shell.
  const html = renderToStaticMarkup(
    <main>{pages.map(({ default: Article }, i) => <Article key={guides[i].id} />)}</main>
  );
  const $ = load(html);
  const articles = $("article").toArray();
  assert.deepEqual(articles.map(node => node.attribs.id), guides.map(g => g.id));
  const ids = $("[id]").toArray().map(node => node.attribs.id);
  const localIds = new Set(ids);
  assert.equal(localIds.size, ids.length, "A guide or section ID was reused");
  const anchors: Record<string, string> = Object.create(null);
  const search: Section[] = [];
  const metadata = articles.map((node, i) => {
    const { id, title, group } = guides[i];
    const article = $(node);
    assert.equal(article.children().first().get(0)?.name, "h1", "Start " + id + " with its title");
    assert.equal(article.find("h1").text(), title, "Guide title differs from navigation on " + id);
    const targets = article.find("[id]").not("svg, svg *, [role=tab], [data-markdown-ignore], [data-markdown-ignore] *");
    for (const target of [node, ...targets.toArray()]) {
      const anchor = target.attribs.id;
      assert.match(anchor, /^[a-z][a-z0-9-]*$/, "Unstable guide anchor " + anchor + " on " + id);
      anchors[anchor] = id;
    }
    // Search the walkthroughs themselves. Exclude controls and live preview
    // state, keeping every tab panel and its instructions in the index.
    const body = article.clone();
    body.find("[data-markdown-ignore], .app-finder, .filename").remove();
    // The examples directory has its own outline for each focused app.
    // Keep search grouped by task while linking to every authored subheading.
    const headings: Heading[] = [];
    for (const heading of body.find(id === "apps" ? "h2" : "h2, h3, h4").toArray()) {
      const target = heading.attribs.id;
      const label = $(heading).text().trim();
      const level = Number(heading.name.slice(1));
      assert(target && label && anchors[target] === id, "Missing heading or anchor on " + id);
      assert(level <= (headings.at(-1)?.level ?? (headings.length ? 2 : 1)) + 1, "Skipped heading level at " + target);
      const item: Heading = { id: target, title: label };
      if (level !== 2) item.level = level;
      if ($(heading).children("code").text() === label) item.code = true;
      headings.push(item);
    }
    for (const [index, child] of body.children().toArray().entries()) {
      const el = $(child);
      if (index === 0 || el.is("h2")) {
        const item = index ? { id: child.attribs.id, title: el.text() } : { id, title };
        assert(item.id && item.title, "Missing heading in " + id);
        const app = id === "apps" && index ? apps.find(app => app.id === item.id) : undefined;
        search.push({ ...item, category: app?.group ?? (index ? title : ""), content: app?.search ?? "", terms: [] });
      } else {
        const section = search.at(-1)!;
        section.content += " " + el.text().toLowerCase();
        for (const term of el.find("code, dt").not("pre code").toArray()) section.terms.push($(term).text().toLowerCase());
      }
    }
    const description = article.children("p").first().text().trim();
    assert(description, "Missing summary for " + id);
    return { id, title, group, path: id.replace(/-guide$/, ""), description, headings };
  });

  const references = new Set<string>();
  for (const a of $("a[href^='#']").toArray()) {
    const id = a.attribs.href.slice(1);
    if (id === "api" || id.startsWith("api-")) references.add(id);
    else assert(anchors[id], "Unknown guide link " + id);
  }
  for (const id of Object.keys(searchAliases)) {
    assert(search.some(item => item.id === id), "Search aliases point to missing section " + id);
  }
  for (const item of search) {
    item.aliases = searchAliases[item.id];
    item.content = item.content.replace(/\s+/g, " ").trim();
  }
  for (const control of $("[aria-controls]").toArray()) {
    const id = control.attribs["aria-controls"];
    assert(localIds.has(id), "Missing control target " + id);
  }
  const media = new Set(["fold-rounded-16.png", "fold-rounded-32.png", "fold-rounded-64.png"]);
  for (const img of $("img").toArray()) {
    assert.match(img.attribs.src, /^media\/[\w.-]+\.(jpg|png)$/);
    media.add(img.attribs.src.slice(6));
  }
  return { html, snippets: readSnippets($), search, metadata, anchors, media: [...media], references };
}
