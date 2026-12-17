import { readFile } from "node:fs/promises";
import ts from "typescript";
import { nativePackage } from "../../../packages/core/src/native-paths";
import type { ApiPage } from "../../src/reference/model";
import { benchmarksPage } from "./command-benchmarks";
import { checkoutPage } from "./command-checkout";
import { checksPage } from "./command-checks";
import { checkCommandFlags } from "./command-flags";
import { docsPage } from "./command-docs";
import { projectPage } from "./command-project";

const root = new URL("../../../", import.meta.url);
const readSource = (path: string) => readFile(new URL(path, root), "utf8");

// Read the script keys without running the generator or any shell command.
// Tests also create all six starter variants and check their real manifests.
function starterScripts(text: string): string[] {
  const file = ts.createSourceFile("create-app.ts", text, ts.ScriptTarget.Latest);
  const keys: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(file) === "scripts" && ts.isObjectLiteralExpression(node.initializer)) {
      for (const item of node.initializer.properties) {
        if (!ts.isPropertyAssignment(item) || !(ts.isIdentifier(item.name) || ts.isStringLiteral(item.name)))
          throw Error("Expected literal starter script names in tools/create-app.ts");
        keys.push(item.name.text);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return keys;
}

function checkScripts(context: string, scripts: string[], entries: string[]) {
  for (const name of scripts) if (!entries.includes(name)) throw Error("Undocumented " + context + " command " + name);
  for (const name of entries) if (!scripts.includes(name)) throw Error("Stale " + context + " command " + name);
  if (new Set(entries).size !== entries.length) throw Error("Duplicate " + context + " command");
}

export async function commandPages(read = readSource): Promise<ApiPage[]> {
  const [manifest, starter, site] = await Promise.all(["package.json", "tools/create-app.ts", "docs/package.json"].map(read));
  const scripts: Record<string, string> = JSON.parse(manifest).scripts;
  const project = projectPage(), docs = docsPage();
  const checkout = [checkoutPage(scripts), checksPage(), benchmarksPage()];
  const names = (page: ApiPage) => page.sections.flatMap(s => s.entries)
    .filter(entry => entry.name.startsWith("bun run ")).map(entry => entry.name.slice("bun run ".length));
  const aliases = names(docs).filter(name => name.startsWith("docs:"));
  checkScripts("checkout", Object.keys(scripts), [...checkout.flatMap(names), ...aliases]);
  checkScripts("starter", starterScripts(starter), names(project));
  checkScripts("docs", Object.keys(JSON.parse(site).scripts), names(docs).map(name => name.replace(/^docs:/, "")));
  for (const alias of aliases) {
    if (scripts[alias] !== "bun run --cwd docs " + alias.slice(5)) throw Error("Changed docs shortcut " + alias);
  }
  const native = JSON.parse(await read(nativePackage + "/package.json")).scripts;
  for (const [name, expected] of Object.entries({ build: "swift build", test: "swift test --no-parallel" })) {
    if (scripts[name + ":native"] !== "bun run --cwd " + nativePackage + " " + name || native[name] !== expected)
      throw Error("Changed Swift workspace shortcut " + name + ":native");
  }
  const pages = [checkout[0], project, ...checkout.slice(1), docs];
  await checkCommandFlags(pages, read);
  return pages;
}
