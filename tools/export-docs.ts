import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";

// Preserve the guide's examples, screenshots, search and keyboard navigation
// in a single file. Inline only assets referenced by the checked-in guide.
const root = resolve(import.meta.dir, "..");
const dir = resolve(root, "docs");
const read = (name: string) => readFile(resolve(dir, name), "utf8");
const [source, css, script] = await Promise.all(["index.html","styles.css","docs.js"].map(read));
assert(!/<\/script/i.test(script) && !/<\/style/i.test(css));
let html = source
  .replace('<link rel="stylesheet" href="styles.css">', () => "<style>\n" + css + "</style>")
  .replace('<script src="docs.js" defer></script>', "")
  .replace("</body>", () => "<script>\n" + script + "</script>\n</body>");
const paths = new Set([...html.matchAll(/"(media\/[\w.-]+\.(?:jpg|png))"/g)].map(match => match[1]));
for (const path of paths) {
  const mime = path.endsWith(".jpg") ? "image/jpeg" : "image/png";
  const data = await readFile(resolve(dir, path));
  html = html.replaceAll('"' + path + '"', '"data:' + mime + ';base64,' + data.toString("base64") + '"');
}
assert(!/(?:href=|src=|url\()"media\/|<script src=|rel="stylesheet"/.test(html));
const output = resolve(root, ".build/Foreign-Views-Docs.html");
await mkdir(resolve(root, ".build"), { recursive: true });
await writeFile(output, html);
console.log(output, "·", paths.size, "embedded images");
