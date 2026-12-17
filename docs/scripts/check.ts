// Verify the static output, local Wrangler preview or production Worker.
// Only the supplied origin is contacted. Repository links are checked locally.
import { strict as assert } from "node:assert";
import { readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { load } from "cheerio/slim";
import { content, readSnippets } from "./content";
import { articleElements } from "./markdown";
import { appGroups, apps } from "../src/apps-data";
import { loaders } from "../src/generated/loaders";
import { guideGroups, lessons, sectionFor } from "../src/guides";
import { pageMarkdown } from "../src/markdown";
import { href, pages, type Page } from "../src/navigation";
import { groups } from "../src/reference/groups";
import { memberId, type ApiPage } from "../src/reference/model";
import { packageGroups, topicsFor } from "../src/reference/tasks";
import { loadSearch } from "../src/search";
import { codeLink, markdownPath, origin as canonical, pathOf, repository } from "../src/site";
import targets from "../src/generated/targets.json";

const root = resolve(import.meta.dir, "../..");
const dist = resolve(root, "docs/dist/client");
const origin = process.argv[2] ? new URL(process.argv[2]).origin : undefined;
const { anchors, snippets } = await content();
const search = await loadSearch();
const routes = [...pages.values()].map(page => pathOf(page.path));
const packages = topicsFor("Packages", [...pages.values()].filter(page => page.group === "Packages"))
  .flatMap(topic => topic.pages);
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

function verifyNavigation($: ReturnType<typeof load>, page: Page) {
  const section = sectionFor(page.id);
  const topics = { Guides: lessons, Reference: [...groups, ...packages], Examples: apps }[section];
  const links = (selector: string) => $(selector).toArray().map(node => $(node).attr("href"));
  assert.deepEqual($(".sections a").toArray().map(node => $(node).text()), ["Guides", "Reference", "Examples"], page.path);
  assert.equal($(".sections a[aria-current=location]").text(), section, page.path);
  assert.equal($("#topics").attr("aria-label"), section, page.path);
  assert.deepEqual(links("#topics a"), topics.map(item => href(item.id)), "Unexpected sidebar on " + page.path);
  const titles = section === "Reference" ? packageGroups.map(group => group.title)
    : [...(section === "Guides" ? guideGroups : appGroups).keys()];
  assert.deepEqual($("#topics h2").toArray().map(node => $(node).text()), titles, page.path);
  assert.equal($("#topics h2").children().length, 0, "Sidebar headings must be plain text on " + page.path);
  if (section === "Reference") {
    assert.deepEqual(links("#topics .package-group a"), packages.map(item => href(item.id)), page.path);
  } else {
    assert.equal($("#topics").find("details, button, [aria-expanded], [hidden], [aria-hidden=true]").length,
      0, "All sidebar links should be visible on " + page.path);
  }
  const pager = $('nav[aria-label="Adjacent guides"]');
  if (section === "Guides") {
    const index = lessons.findIndex(lesson => lesson.id === page.id);
    const previous = lessons[index - 1], next = lessons[index + 1];
    assert.equal(pager.find("a[rel=prev]").attr("href"), previous && href(previous.id), "Wrong previous guide on " + page.path);
    assert.equal(pager.find("a[rel=next]").attr("href"), next && href(next.id), "Wrong next guide on " + page.path);
  } else assert.equal(pager.length, 0, "Guide navigation outside Guides on " + page.path);
  // Each package has its own sidebar link. Other details highlight their family.
  const selected = topics.find(topic => topic.id === page.id);
  const family = selected ? undefined : groups.find(group => group.group === page.group);
  assert.deepEqual(links("#topics a[aria-current=page]"), selected ? [href(selected.id)] : [], page.path);
  assert.deepEqual(links("#topics a[aria-current=location]"), family ? [href(family.id)] : [], page.path);
  assert.equal($("#topics details:not([open]) a[aria-current]").length, 0, "Hidden selection on " + page.path);
  // API entry links come from the loaded article, so the shared navigation
  // metadata only needs the section headings. Nested members stay collapsed.
  const headings = section === "Guides" ? "h2[id], h3[id], h4[id]" : "h2[id], .entry-group > .api-entry[id]";
  const outline = $("article").find(headings).toArray().map(node => {
    const entry = $(node).hasClass("api-entry");
    const id = section === "Reference" ? memberId(page.id, node.attribs.id) : node.attribs.id;
    const title = (entry ? $(node).children(".entry-title").children("h3").text() : $(node).text()).trim();
    const code = entry || $(node).children("code").text() === title;
    return { id, title, level: entry ? 3 : Number(node.name[1]), entry, code };
  });
  assert.deepEqual(outline.filter(h => !h.entry).map(({ id, title, level }) => ({ id, title, level })),
    page.headings.map(({ id, title, level = 2 }) => ({ id, title, level })), page.path);
  if (section === "Examples") {
    // A direct link opens one example with its own outline after hydration.
    // The static directory must expose the same anchors without JavaScript.
    for (const app of apps) {
      const steps = $('article [data-example="' + app.key + '"] h3').toArray();
      assert.deepEqual(steps.map(node => ({ id: $(node).attr("id"), title: $(node).text() })), app.headings, app.id);
    }
  }
  for (const selector of [".outline", ".more-tools"]) {
    const items = $(selector).find("nav a").toArray();
    assert.deepEqual(items.map(node => ({
      href: node.attribs.href, title: $(node).text(), level: Number(node.attribs["data-level"]),
      code: $(node).children("code").length > 0,
    })), outline.map(h => ({ href: href(h.id), title: h.title, level: h.level, code: h.code })),
      "Wrong outline in " + selector + " on " + page.path);
  }
}

async function verifyProvider($: ReturnType<typeof load>, page: Page, markdown: string) {
  const { provider, source } = (await loaders[page.id]()).default as ApiPage;
  assert(provider && source, "Missing component provenance on " + page.path);
  assert.equal($("article").attr("data-provider"), provider.name, page.path);
  const exports = provider.exports.map(item => href(item.id));
  const sources = [codeLink(source), ...(provider.source ? [codeLink(provider.source)] : [])];
  assert.deepEqual($(".api-exports a").toArray().map(a => a.attribs.href), exports, page.path);
  assert.deepEqual($(".api-provider a.code-source").toArray().map(a => a.attribs.href), sources, page.path);
  for (const url of [...exports.map(path => canonical + path), ...sources]) {
    assert(markdown.includes("(" + url + ")"), "Missing Markdown link to " + url + " on " + page.path);
  }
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
  if (page.group === "Components") await verifyProvider($, page, expected);
  if (origin) {
    const response = await get(markdown);
    assert.match(response.headers.get("content-type") ?? "", /^text\/plain;\s*charset=utf-8$/i, markdown);
    assert.doesNotMatch(response.headers.get("content-disposition") ?? "", /attachment/i, markdown);
    assert.equal(await response.text(), expected, "Wrong Markdown response at " + markdown);
  }
  verifyNavigation($, page);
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
  copies.set(page.id, readSnippets($));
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
