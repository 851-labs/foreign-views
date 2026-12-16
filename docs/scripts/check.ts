// Check the rendered HTML, not only the TypeScript that produced it.
// Supply an origin to repeat the checks against Workers Static Assets.
import { strict as assert } from "node:assert";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { load } from "cheerio/slim";
import { content } from "./content";
import { guides } from "../src/guides";
import { href } from "../src/navigation";
import { origin as canonical, pathOf } from "../src/site";

const dist = resolve(import.meta.dir, "../dist/client");
const origin = process.argv[2] ? new URL(process.argv[2]).origin : undefined;
const { anchors, search, snippets } = await content();
const routes = guides.map(guide => pathOf(guide.id));
const assets = new Set((await readdir(resolve(dist, "assets"))).map(file => "/assets/" + file));
const copies: typeof snippets = [];
const ids = new Map<string, Set<string>>();
const links: [string, string][] = [];

async function get(path: string, expected = 200) {
  const response = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, expected, path + " returned " + response.status);
  return response;
}

for (const [i, guide] of guides.entries()) {
  const route = routes[i];
  const file = resolve(dist, route === "/" ? "index.html" : guide.id + ".html");
  const html = origin ? await (await get(route)).text() : await Bun.file(file).text();
  const $ = load(html);
  assert.equal($("title").text(), guide.title + " · Foreign Views Docs", route);
  assert($('meta[name="description"]').attr("content"), "Missing description for " + route);
  assert.equal($('link[rel="canonical"]').attr("href"), canonical + route);
  assert.equal($("article").length, 1, "Wrong article count on " + route);
  assert.equal($("article").attr("id"), guide.id);
  assert.equal($("article h1").length, 1);
  assert.equal($("#topics a[aria-current=page]").attr("href"), route);
  assert.deepEqual($("#topics a").toArray().map(a => a.attribs.href), routes);
  const pageIds = $("[id]").toArray().map(node => node.attribs.id);
  ids.set(route, new Set(pageIds));
  assert.equal(ids.get(route)!.size, pageIds.length, "Duplicate ID on " + route);
  for (const node of $("pre").toArray()) {
    copies.push({ file: node.attribs["data-file"], text: $(node).find("code").text() });
  }
  for (const node of $("a").toArray()) {
    const target = node.attribs.href;
    assert(target, "Missing link in " + route);
    if (!target.startsWith("https://")) links.push([route, target]);
  }
  for (const node of $("img, script[src], link[rel!=canonical]").toArray()) {
    const path = node.attribs.src || node.attribs.href;
    assert(assets.has(path), "Unexpected or missing asset " + path);
  }
}
assert.deepEqual(copies, snippets, "A prerendered snippet differs from its original");
for (const id of Object.keys(anchors)) links.push(["/", href(id)]);
for (const { id } of search) assert(anchors[id], "Unknown search result " + id);
for (const [from, link] of links) {
  const target = new URL(link, "https://example.org" + from);
  assert(ids.has(target.pathname), "Unknown route " + link + " from " + from);
  if (target.hash) assert(ids.get(target.pathname)!.has(target.hash.slice(1)), "Broken link " + link);
}
assert(await Bun.file(resolve(dist, "404.html")).exists());
const sitemap = origin ? await (await get("/sitemap.xml")).text() : await Bun.file(resolve(dist, "sitemap.xml")).text();
const xml = load(sitemap, { xmlMode: true });
const locations = xml("url > loc").toArray().map(node => xml(node).text());
assert.deepEqual(locations.sort(), routes.map(route => canonical + route).sort(), "Sitemap and guide paths differ");

if (origin) {
  await get("/guide-that-does-not-exist", 404);
  const paths = Array.from(assets);
  for (let i = 0; i < paths.length; i += 6) {
    await Promise.all(paths.slice(i, i + 6).map(async path => {
      const response = await get(path);
      const local = Bun.file(dist + path);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert(bytes.equals(Buffer.from(await local.arrayBuffer())), "Wrong asset at " + path);
    }));
  }
}

console.log(origin ?? "Prerender", "·", routes.length, "pages ·", Object.keys(anchors).length,
  "anchor destinations ·", copies.length, "snippets ·", search.length, "search results ·", assets.size, "assets");
