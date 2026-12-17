import { strict as assert } from "node:assert";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio/slim";
import { prepareLibrary } from "../library/prepare";
import { Sidebar } from "../src/components/Sidebar";
import { guides } from "../src/guides";
import type { Section } from "../src/search";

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
  const html = renderToStaticMarkup(<>
    <Sidebar />
    <main>{pages.map(({ default: Article }, i) => <Article key={guides[i].id} />)}</main>
  </>);
  const $ = load(html);
  const articles = $("article").toArray();
  assert.deepEqual(articles.map(node => node.attribs.id), guides.map(g => g.id));
  const ids = $("[id]").toArray().map(node => node.attribs.id);
  assert.equal(new Set(ids).size, ids.length, "A guide or section ID was reused");
  const anchors: Record<string, string> = Object.create(null);
  const search: Section[] = [];
  const metadata = articles.map((node, i) => {
    const { id, title, group } = guides[i];
    const article = $(node);
    for (const target of [node, ...article.find("[id]").not("svg, svg *, [role=tab]").toArray()]) anchors[target.attribs.id] = id;
    const headings: { id: string; title: string }[] = [];
    for (const [index, child] of article.children().toArray().entries()) {
      const el = $(child);
      if (index === 0 || el.is("h2")) {
        const item = index ? { id: child.attribs.id, title: el.text() } : { id, title };
        assert(item.id && item.title, "Missing heading in " + id);
        if (index) headings.push(item);
        search.push({ ...item, category: index ? title : "", content: "", terms: [] });
      } else {
        const section = search.at(-1)!;
        section.content += " " + el.text().toLowerCase();
        if (!el.is(".snippet")) {
          for (const term of el.find("code, dt").toArray()) section.terms.push($(term).text().toLowerCase());
        }
      }
    }
    const description = article.find("p").first().text();
    assert(description, "A guide needs a summary for its page metadata");
    return { id, title, group, path: id.replace(/-guide$/, ""), description, headings };
  });

  const references = new Set<string>();
  for (const a of $("a[href^='#']").toArray()) {
    const id = a.attribs.href.slice(1);
    if (id === "api" || id.startsWith("api-")) references.add(id);
    else assert(anchors[id], "Unknown guide link " + id);
  }
  for (const item of search) {
    if (item.id === "appkit") item.aliases = ["AppKit", "plain TypeScript"];
    if (item.id === "keep-folders-open") item.aliases = ["outline view", "keep folders open", "folder disclosure", "NSOutlineView"];
    item.content = item.content.replace(/\s+/g, " ").trim();
  }
  for (const control of $("[aria-controls]").toArray()) assert(anchors[control.attribs["aria-controls"]]);
  const media = new Set(["fold-rounded-16.png", "fold-rounded-32.png", "fold-rounded-64.png"]);
  for (const img of $("img").toArray()) {
    assert.match(img.attribs.src, /^media\/[\w.-]+\.(jpg|png)$/);
    media.add(img.attribs.src.slice(6));
  }
  return { html, snippets: readSnippets($), search, metadata, anchors, media: [...media], references };
}
