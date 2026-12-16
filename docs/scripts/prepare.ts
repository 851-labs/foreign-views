import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { content } from "./content";

const { html, snippets, metadata, anchors, search, media } = await content();

if (process.argv.includes("--inspect")) {
  // tools/verify-docs.ts runs these exact snippets against the native SDK.
  console.log(JSON.stringify({ html, snippets }));
} else {
  const dir = join(import.meta.dir, "../src/generated");
  await mkdir(dir, { recursive: true });
  for (const [name, data] of Object.entries({ navigation: { metadata, anchors }, media, search })) {
    const path = join(dir, name + ".json");
    const value = JSON.stringify(data);
    if (await Bun.file(path).text().catch(() => "") !== value) await writeFile(path, value);
  }

  // Let Vite fingerprint only the referenced assets. Local screenshots or
  // draft files in docs/media must never end up in a deployment.
  const source = [
    ...media.map((file, i) => 'import image' + i + ' from "../../media/' + file + '?url";'),
    "const images: Record<string, string> = {",
    ...media.map((file, i) => '  "' + file + '": image' + i + ','),
    "};",
    "export function media(file: string) { return images[file]; }",
  ].join("\n");
  const path = join(dir, "assets.ts");
  if (await Bun.file(path).text().catch(() => "") !== source) await writeFile(path, source);
}
