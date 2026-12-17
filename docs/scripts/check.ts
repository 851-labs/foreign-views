// Verify the static output, local Wrangler preview or production Worker.
// Only the supplied origin is contacted. Repository links are checked locally.
import { strict as assert } from "node:assert";
import { readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { load } from "cheerio/slim";
import { content } from "./content";
import { articleElements } from "./markdown";
import { pageMarkdown } from "../src/markdown";
import { href, pages, type Page } from "../src/navigation";
import { loadSearch } from "../src/search";
import { markdownPath, origin as canonical, pathOf, repository } from "../src/site";
import targets from "../src/generated/targets.json";

const root = resolve(import.meta.dir, "../..");
const dist = resolve(root, "docs/dist/client");
const origin = process.argv[2] ? new URL(process.argv[2]).origin : undefined;
const { anchors, snippets } = await content();
const search = await loadSearch();
const routes = [...pages.values()].map(page => pathOf(page.path));
const assets = new Set((await readdir(resolve(dist, "assets"))).map(file => "/assets/" + file));
for (const file of ["/fonts/InterVariable.woff2", "/fonts/Inter-LICENSE.txt", "/Tabler-LICENSE.txt"]) {
  const original = Bun.file(resolve(root, "docs/public" + file));
  const built = Bun.file(dist + file);
  assert(Buffer.from(await built.arrayBuffer()).equals(Buffer.from(await original.arrayBuffer())), "Missing asset " + file);
  assets.add(file);
}
const ids = new Map<string, Set<string>>();
const links: [string, string][] = [];
const sources = new Set<string>();
const copies = new Map<string, typeof snippets>();

async function get(path: string, expected = 200) {
  const response = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, expected, path + " returned " + response.status);
  return response;
}

async function batched<T>(list: T[], run: (x: T) => Promise<void>) {
  for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(run));
}

async function verify(page: Page) {
  const route = pathOf(page.path);
  const file = resolve(dist, route === "/" ? "index.html" : page.path + ".html");
  const html = origin ? await (await get(route)).text() : await Bun.file(file).text();
  const $ = load(html);
  assert.equal($("title").text(), page.title + " · Foreign Views Docs", route);
  assert.equal($('meta[name="description"]').attr("content"), page.description, route);
  assert.equal($('link[rel="canonical"]').attr("href"), canonical + route);
  assert.equal($('meta[property="og:url"]').attr("content"), canonical + route);
  assert.equal($("article").length, 1, "Wrong article count on " + route);
  assert.equal($("article").attr("id"), page.id);
  assert.equal($("article h1").length, 1);
  const markdown = markdownPath(page.path);
  assert.equal(markdown, route + ".md");
  assert.equal($('link[rel="alternate"][type="text/markdown"]').attr("href"), markdown);
  for (const selector of [".outline", ".more-tools"]) {
    assert.equal($(selector + " a.view-markdown").attr("href"), markdown, route);
  }
  const [article] = articleElements($.html("article"));
  const expected = pageMarkdown(article, page.id);
  assert.equal(await Bun.file(dist + markdown).text(), expected, "Wrong Markdown at " + markdown);
  if (origin) {
    const response = await get(markdown);
    assert.match(response.headers.get("content-type") ?? "", /^text\/plain;\s*charset=utf-8$/i, markdown);
    assert.doesNotMatch(response.headers.get("content-disposition") ?? "", /attachment/i, markdown);
    assert.equal(await response.text(), expected, "Wrong Markdown response at " + markdown);
  }
  assert.equal($("#topics a[aria-current=page]").length, 1, route);
  assert.equal($("#topics a[aria-current=page]").attr("href"), route);
  const pageIds = $("[id]").toArray().map(node => node.attribs.id);
  const seen = new Set(pageIds);
  ids.set(route, seen);
  assert.equal(seen.size, pageIds.length, "Duplicate ID on " + route);
  const localRefs = ["aria-controls", "aria-labelledby", "aria-describedby", "for"];
  for (const el of $(localRefs.map(a => "[" + a + "]").join(",")).toArray()) {
    for (const attr of localRefs) {
      const refs = $(el).attr(attr);
      if (refs) for (const key of refs.split(/\s+/)) assert(seen.has(key), route + " missing " + attr + " target " + key);
    }
  }
  for (const el of $("button, input, select").toArray()) {
    const label = el.attribs["aria-label"] || el.attribs["aria-labelledby"] || $(el).closest("label").text() || $(el).text();
    assert(label?.trim(), "Unnamed " + el.name + " in " + route);
  }
  for (const img of $("img").toArray()) assert("alt" in img.attribs, "Missing image alternative in " + route);
  copies.set(page.id, $("pre").toArray().map(node => ({
    file: node.attribs["data-file"], text: $(node).find("code").text(),
  })));
  for (const node of $("a").toArray()) {
    const target = node.attribs.href;
    assert(target && ($(node).text().trim() || node.attribs["aria-label"]), "Empty link in " + route);
    if (target.startsWith(repository + "/")) {
      const match = /^(blob|tree|edit)\/main\/([^#]+)/.exec(target.slice(repository.length + 1));
      if (match) sources.add(decodeURIComponent(match[2]));
    } else if (target !== markdown && !target.startsWith("https://")) links.push([route, target]);
  }
  for (const node of $("img, script[src], link[rel!=canonical][rel!=alternate]").toArray()) {
    const path = node.attribs.src || node.attribs.href;
    assert(assets.has(path), "Unexpected or missing asset " + path);
    assert(!/^\/assets\/search-/.test(path), "Search loaded before use on " + route);
  }
}

await batched([...pages.values()], verify);
await batched([...sources], async source => {
  const file = resolve(root, source);
  assert(file.startsWith(root + "/") && await stat(file).catch(() => false), "Missing GitHub source " + source);
});
const guideCopies = [...pages.values()].filter(p => !p.path.startsWith("api")).flatMap(p => copies.get(p.id)!);
assert.deepEqual(guideCopies, snippets, "A prerendered guide snippet differs from its source");
const known = new Set([...Object.keys(anchors), ...targets]);
assert.equal(new Set(search.map(s => s.id)).size, search.length, "Duplicate search results");
for (const { id } of search) assert(known.has(id), "Unknown search result " + id);
const graph = new Map<string, Set<string>>();
function verifyDestination(from: string, link: string) {
  const target = new URL(link, canonical + from);
  assert.equal(target.origin, canonical, "Unexpected URL " + link);
  assert(ids.has(target.pathname), "Unknown route " + link + " from " + from);
  if (target.hash) assert(ids.get(target.pathname)!.has(target.hash.slice(1)), "Broken link " + link + " from " + from);
  return target.pathname;
}
for (const [from, link] of links) {
  if (!graph.has(from)) graph.set(from, new Set());
  graph.get(from)!.add(verifyDestination(from, link));
}
for (const id of known) verifyDestination("/", href(id));
const reachable = new Set(["/"]);
for (const path of reachable) for (const child of graph.get(path) ?? []) reachable.add(child);
assert.deepEqual([...reachable].sort(), [...routes].sort(), "Some pages cannot be reached from the home page");
assert(await Bun.file(resolve(dist, "404.html")).exists());
const sitemap = origin ? await (await get("/sitemap.xml")).text() : await Bun.file(resolve(dist, "sitemap.xml")).text();
const xml = load(sitemap, { xmlMode: true });
const locations = xml("url > loc").toArray().map(node => xml(node).text());
assert.deepEqual(locations.sort(), routes.map(route => canonical + route).sort(), "Sitemap and page paths differ");

if (origin) {
  await get("/guide-that-does-not-exist", 404);
  await get("/guide-that-does-not-exist.md", 404);
  await get("/api/components/does-not-exist", 404);
  await batched([...assets], async path => {
    const response = await get(path);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert(bytes.equals(Buffer.from(await Bun.file(dist + path).arrayBuffer())), "Wrong asset at " + path);
  });
}

console.log(origin ?? "Prerender", "·", routes.length, "HTML + Markdown pages ·", known.size, "destinations ·", links.length,
  "links ·", snippets.length, "guide snippets ·", search.length, "search results ·", assets.size, "assets");
