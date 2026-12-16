import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";

const core = resolve(import.meta.dir, "../packages/core");
const embedded = join(core, "embedded");

/** Produce a single script for JavaScriptCore. Queue and encoding facilities
 * must exist before the wire schema and React scheduler initialize. */
export async function bundlePanel(input: string, solid = false) {
  const entry = resolve(input);
  const source = Bun.file(entry);
  if (!/\.[jt]sx?$/.test(entry) || !await source.exists()) throw Error("Missing TypeScript panel " + entry);
  const jsx = solid || /@jsxImportSource\s+(?:solid-js|@foreign-views\/solid)\b/.test(await source.slice(0,1024).text());
  const runner = join(embedded, "bootstrap.ts");
  const plugins: Bun.BunPlugin[] = [{
    name: "foreign-views-embedded",
    setup(builder) {
      builder.onResolve({filter: /^\.\/runtime$/}, ({ importer }) => {
        if (dirname(importer) === core) return { path: join(embedded, "runtime.ts") };
      });
      builder.onResolve({filter: /^[a-z]/}, ({ path }) => {
        if (isBuiltin(path) || /^(node:|bun:|bun$)/.test(path)) {
          throw Error("Embedded panels use JavaScriptCore. Move " + path + " to the Swift host or use a Bun window.");
        }
      });
    },
  }];
  if (jsx) {
    const { solidPlugin } = await import("@foreign-views/solid/compiler");
    plugins.push(solidPlugin({ standalone: true }));
  }
  const build = await Bun.build({
    entrypoints: [runner], files: { [runner]: 'import "./environment"; import ' + JSON.stringify(entry) + ';' },
    target: "browser", format: "iife", minify: true, throw: false, plugins,
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".html": "text", ".metal": "text", ".txt": "text" },
  });
  if (!build.success) throw Error(build.logs.map(log => log.message).join("\n"));
  if (build.outputs.length !== 1 || build.outputs[0].size > 16 * 1024 * 1024)
    throw Error("Expected one self-contained script up to 16 MiB");
  return await build.outputs[0].text();
}

export async function writePanel(input: string, output: string, solid = false) {
  if (!output.endsWith(".js") || resolve(input) === resolve(output)) throw Error("Choose a separate .js output");
  const js = await bundlePanel(input, solid);
  const path = resolve(output);
  await mkdir(dirname(path), { recursive: true });
  const pending = path + "." + crypto.randomUUID();
  try {
    await Bun.write(pending, js);
    await rename(pending, path);
  } finally { await rm(pending, { force: true }); }
  return Buffer.byteLength(js);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const [input, output, ...extra] = args.filter(x => x !== "--solid");
  if (!input || !output || extra.length) throw Error("Usage: bun run embed <Panel.ts[x]> <Resources/Panel.js> [--solid]");
  const bytes = await writePanel(input, output, args.includes("--solid"));
  console.log(output + " · " + bytes + " bytes");
}
