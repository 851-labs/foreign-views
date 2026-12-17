import { strict as assert } from "node:assert";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pageId } from "../src/reference/model";
import { content } from "./content";
import { reference } from "./reference";

const verify = process.argv.includes("--check");
const guides = await content(verify);
const guideIds = new Set(Object.keys(guides.anchors));
const api = await reference(guideIds);
for (const id of guides.references) assert(api.ids.includes(id), "Guide points to missing API " + id);
const { html, snippets, media } = guides;

if (process.argv.includes("--inspect")) {
  // tools/verify-docs.ts compiles complete files. Excerpts share their source's filename.
  console.log(JSON.stringify({ html, snippets: snippets.filter(s => !s.excerpt), referenceIds: api.ids }));
} else {
  const dir = join(import.meta.dir, "../src/generated");
  const data = join(dir, "pages");
  if (!verify) await mkdir(data, { recursive: true });
  async function save(file: string, source: string, directory = dir) {
    const path = join(directory, file);
    if (await Bun.file(path).text().catch(() => "") === source) return;
    assert(!verify, "Generated file missing or out of date " + file);
    await writeFile(path, source);
  }
  const metadata = [...guides.metadata, ...api.metadata];
  assert.equal(metadata.length, new Set(metadata.map(p => p.path)).size, "Duplicate page URL");
  const search = [...guides.search, ...api.search];
  const files = new Set(api.pages.map(page => pageId(page.path) + ".json"));
  for (const page of api.pages) await save("pages/" + pageId(page.path) + ".json", JSON.stringify(page));
  for (const file of await readdir(data)) {
    if (/^api-[\w-]+\.json$/.test(file) && !files.has(file)) {
      assert(!verify, "Stale API file " + file);
      await unlink(join(data, file));
    }
  }
  for (const [name, payload] of Object.entries({
    navigation: { metadata, anchors: guides.anchors }, media,
    "search-guides": guides.search,
    "search-reference": api.search.filter(s => !s.id.startsWith("api-packages-")),
    "search-packages": api.search.filter(s => s.id.startsWith("api-packages-")),
    coverage: api.coverage, targets: api.ids,
  })) await save(name + ".json", JSON.stringify(payload));
  // Literal dynamic imports work for Vite's split chunks and Bun's single-file reader.
  await save("loaders.ts", [
    'export const loaders: Record<string, () => Promise<{ default: unknown }>> = {',
    ...api.pages.map(page => `  "${pageId(page.path)}": () => import("./pages/${pageId(page.path)}.json"),`),
    "};\n",
  ].join("\n"));

  // Never publish unreferenced drafts from docs/media.
  await save("assets.ts", [
    ...media.map((file, i) => 'import image' + i + ' from "../../media/' + file + '?url";'),
    "const images: Record<string, string> = {",
    ...media.map((file, i) => '  "' + file + '": image' + i + ','),
    "};",
    "export function media(file: string) { return images[file]; }\n",
  ].join("\n"));
  // The registry reads the freshly generated navigation and lazy loaders.
  // Keep this build-only cache outside the browser source tree.
  const { markdownAssets } = await import("./markdown");
  const cache = join(import.meta.dir, "../../.build");
  if (!verify) await mkdir(cache, { recursive: true });
  await save("docs-markdown.json", JSON.stringify(await markdownAssets(html)), cache);
  console.log(metadata.length, "pages ·", api.ids.length, "API destinations ·", search.length, "search results");
  if (process.argv.includes("--coverage")) console.log(JSON.stringify(api.coverage.summary, null, 2));
}
