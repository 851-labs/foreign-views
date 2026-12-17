import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";
import { sdkRoot, usageError } from "./project";

const core = join(sdkRoot, "packages/core/src");
const embedded = join(core, "embedded");

/** Produce a single script for JavaScriptCore. Queue and encoding facilities
 * must exist before the wire schema and React scheduler initialize. */
async function bundleProgram(input: string, solid: boolean, kind: "panel" | "window") {
  const entry = resolve(input);
  const source = Bun.file(entry);
  if (!/\.[jt]sx?$/.test(entry) || !await source.exists()) throw Error("Missing TypeScript " + kind + " " + entry);
  const jsx = solid || /@jsxImportSource\s+(?:solid-js|@foreign-views\/solid)\b/.test(await source.slice(0,1024).text());
  const runner = join(embedded, "bootstrap.ts");
  const plugins: Bun.BunPlugin[] = [{
    name: "foreign-views-embedded",
    setup(builder) {
      builder.onResolve({filter: /^\.\/runtime$/}, ({ importer }) => {
        if (dirname(importer) === core) return { path: join(embedded, kind === "panel" ? "runtime.ts" : "window.ts") };
      });
      builder.onResolve({filter: /^[a-z]/}, ({ path }) => {
        if (isBuiltin(path) || /^(node:|bun:|bun$)/.test(path)) {
          throw Error("JavaScriptCore does not provide " + path + ". Use a native service or build with Bun.");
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
    target: "browser", format: "iife", metafile: true, minify: true, throw: false, plugins,
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".html": "text", ".metal": "text", ".txt": "text" },
  });
  if (!build.success) throw Error(build.logs.map(log => log.message).join("\n"));
  if (build.outputs.length !== 1 || build.outputs[0].size > 16 * 1024 * 1024)
    throw Error("Expected one self-contained script up to 16 MiB");
  return { script: await build.outputs[0].text(), metafile: build.metafile };
}

export function compilePanel(input: string, solid = false) {
  return bundleProgram(input, solid, "panel");
}

export async function bundlePanel(input: string, solid = false) {
  return (await compilePanel(input, solid)).script;
}
/** Report common missing globals that can survive tree shaking without
 * an import (for example Bun.file). This is a compatibility diagnostic,
 * not a security check. It never runs the application's JavaScript. */
async function checkGlobals(script: string) {
  const { default: ts } = await import("typescript");
  const id = "Main.js";
  const file = ts.createSourceFile(id, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const options = { allowJs: true, noLib: true, noResolve: true, types: [] };
  const compiler = ts.createCompilerHost(options);
  compiler.getSourceFile = path => path === id ? file : undefined;
  const program = ts.createProgram([id], options, compiler);
  const checker = program.getTypeChecker();
  const missing = new Set<string>();
  function visit(node: import("typescript").Node) {
    // The script includes quoted markup and shaders. Only flag unresolved
    // expressions in executable JS, never strings, comments or local names.
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node) ||
        ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const target = node.expression;
      if (ts.isIdentifier(target) && !checker.getSymbolAtLocation(target)) {
        if (/^(Bun|Buffer|fetch|XMLHttpRequest|WebSocket)$/.test(target.text)) missing.add(target.text);
        if (target.text === "process" && ts.isPropertyAccessExpression(node) && node.name.text === "env")
          missing.add("process.env");
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  if (missing.size) throw Error("JavaScriptCore does not provide " + [...missing].sort().join(", ") +
    ". Use a native service or build with Bun.");
}

export async function bundleWindow(input: string, solid = false) {
  return (await compileWindow(input, solid)).script;
}

export async function compileWindow(input: string, solid = false) {
  const program = await bundleProgram(input, solid, "window");
  await checkGlobals(program.script);
  return program;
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
  const usage = "bun run embed <Panel.ts[x]> <Resources/Panel.js> [--solid]";
  if (args.includes("--help")) {
    console.log(usage + "\n\nBundle one panel for a Swift host using JavaScriptCore.");
    process.exit(0);
  }
  const [input, output, ...extra] = args.filter(x => x !== "--solid");
  if (!input || !output || extra.length) usageError(usage);
  const bytes = await writePanel(input, output, args.includes("--solid"));
  console.log(output + " · " + bytes + " bytes");
}
