import { strict as assert } from "node:assert";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio/slim";
import { Sidebar } from "../src/components/Sidebar";
import { guides } from "../src/guides";
import type { Section } from "../src/search";

// Render the same components used by Start and the offline export. Derive
// sections, links, code and media from the rendered text, including tab panels.
export async function content() {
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
    const { id, title } = guides[i];
    const article = $(node);
    for (const target of [node, ...article.find("[id]").toArray()]) anchors[target.attribs.id] = id;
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
    return { id, description, headings };
  });

  for (const a of $("a[href^='#']").toArray()) assert(anchors[a.attribs.href.slice(1)], "Unknown link " + a.attribs.href);
  for (const control of $("[aria-controls]").toArray()) assert(anchors[control.attribs["aria-controls"]]);
  const media = new Set(["fold-rounded-16.png", "fold-rounded-32.png", "fold-rounded-64.png", "lumen.jpg"]);
  for (const img of $("img").toArray()) {
    assert.match(img.attribs.src, /^media\/[\w.-]+\.(jpg|png)$/);
    media.add(img.attribs.src.slice(6));
  }
  const snippets = $("pre").toArray().map(node => ({
    file: node.attribs["data-file"], text: $(node).find("code").text(),
  }));
  return { html, snippets, search, metadata, anchors, media: [...media] };
}
