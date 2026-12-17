import { strict as assert } from "node:assert";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import files from "../src/generated/media.json";

// Production React, all lazy imports and search run locally, even on file://.
const root = resolve(import.meta.dir, "..");
const result = await Bun.build({
  entrypoints: [resolve(root, "src/offline.tsx")],
  target: "browser", format: "iife", minify: true, splitting: false,
  define: { "process.env.NODE_ENV": '"production"' },
});
assert.equal(result.outputs.length, 1, "Offline docs need a single script");
const script = (await result.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
const media: Record<string, string> = {};
for (const name of files) {
  const file = Bun.file(resolve(root, "media", name));
  media[name] = "data:" + file.type + ";base64," + Buffer.from(await file.arrayBuffer()).toString("base64");
}
const styles = await readFile(resolve(root, "styles.css"), "utf8");
const sheets = new Map(await Promise.all([...styles.matchAll(/@import "\.\/([\w.-]+\.css)";/g)].map(async ([line, file]) =>
  [line, await readFile(resolve(root, file), "utf8")] as const)));
const font = await readFile(resolve(root, "public/fonts/InterVariable.woff2"));
const license = (await Promise.all(["fonts/Inter-LICENSE.txt", "Tabler-LICENSE.txt"].map(
  file => readFile(resolve(root, "public", file), "utf8"),
))).join("\n");
const css = styles.replaceAll(/@import .*?;/g, line => {
  assert(sheets.has(line), "Unexpected offline CSS import " + line);
  return sheets.get(line)!;
}).replace('url("/fonts/InterVariable.woff2")', 'url("data:font/woff2;base64,' + font.toString("base64") + '")');
assert(css.includes("data:font/woff2;") && !/<\/style|url\(["']?(?:media|\/fonts)\//i.test(css));
assert(!license.includes("*/"));
const icon = media["fold-rounded-32.png"];
delete media["fold-rounded-32.png"];
delete media["fold-rounded-16.png"];
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Foreign Views Docs</title>
  <link rel="icon" href="${icon}">
  <style>/* ${license} */\n${css}</style>
</head>
<body>
  <div id="manual"><noscript>Enable JavaScript to browse this offline guide.</noscript></div>
  <script type="application/json" id="media">${JSON.stringify(media)}</script>
  <script>${script}</script>
</body>
</html>`;
const output = resolve(root, "../.build/Foreign-Views-Docs.html");
await mkdir(resolve(root, "../.build"), { recursive: true });
await writeFile(output, html);
console.log(output, "·", Object.keys(media).length + 1, "embedded images");
