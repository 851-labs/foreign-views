import { strict as assert } from "node:assert";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { pageMarkdown } from "../src/markdown";
import { pages } from "../src/navigation";
import { articles } from "../src/registry";
import { markdownPath } from "../src/site";

// Bun has no browser DOM. Adapt the existing HTML parser's nodes to the
// read-only DOM properties used by articleMarkdown, including hidden panels.
export function articleElements(html: string): HTMLElement[] {
  const roots = load(html)("article").toArray();
  function adapt(node: typeof roots[number]["children"][number]): Node {
    if (!("attribs" in node)) {
      const value = node.type === "text" ? node.data : "";
      return { nodeType: node.nodeType, nodeValue: value, textContent: value } as Node;
    }
    const childNodes = node.children.map(adapt);
    const children = childNodes.filter(n => n.nodeType === 1);
    const className = node.attribs.class ?? "";
    return {
      nodeType: 1, localName: node.name, childNodes, children, firstElementChild: children[0] ?? null,
      className, classList: { contains: (name: string) => className.split(/\s+/).includes(name) },
      textContent: childNodes.map(n => n.textContent).join(""),
      getAttribute: (key: string) => node.attribs[key] ?? null,
      hasAttribute: (key: string) => Object.hasOwn(node.attribs, key),
    } as unknown as HTMLElement;
  }
  return roots.map(root => adapt(root) as HTMLElement);
}

// Reuse the guide markup from content(). Reference indexes and articles
// render through the same loaders as the site and the offline reader.
export async function markdownAssets(guideHTML: string): Promise<Record<string, string>> {
  const guides = new Map(articleElements(guideHTML).map(article => [article.getAttribute("id"), article]));
  const files: Record<string, string> = {};
  for (const { id, path } of pages.values()) {
    let article = guides.get(id);
    if (!article) {
      const load = articles.get(id);
      assert(load, "Missing Markdown article " + id);
      const { default: Page } = await load();
      const elements = articleElements(renderToStaticMarkup(createElement(Page)));
      assert.equal(elements.length, 1, "Expected one article for " + id);
      article = elements[0];
    }
    assert.equal(article.getAttribute("id"), id, "Mismatched Markdown article");
    const url = markdownPath(path);
    assert.match(url, /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?\.md$/);
    assert(!Object.hasOwn(files, url), "Duplicate Markdown URL " + url);
    files[url] = pageMarkdown(article, id);
  }
  return files;
}
