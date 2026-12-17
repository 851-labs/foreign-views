import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

// Extract real JSX and link to the corresponding lines. Never execute app code
// during site generation. Fail if a refactor makes the selection ambiguous.
async function excerpt(file: string, matches: (node: ts.Node) => boolean) {
  const text = await readFile(join(import.meta.dir, "../../apps/mail/src", file), "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const nodes: ts.Node[] = [];
  function visit(node: ts.Node) {
    if (matches(node)) nodes.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (nodes.length !== 1) throw Error(`Expected one Mail tutorial excerpt in ${file}, found ${nodes.length}`);
  const node = nodes[0];
  const start = source.getLineAndCharacterOfPosition(node.getStart());
  const end = source.getLineAndCharacterOfPosition(node.getEnd());
  return {
    file,
    code: node.getText().replaceAll("\n" + " ".repeat(start.character), "\n"),
    href: `https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/${file}#L${start.line + 1}-L${end.line + 1}`,
  };
}

// The reader, the website and check.ts use the same runnable files.
export async function prepareLibrary(verify = false) {
  const files = ["AppKit.ts", "React.tsx", "Solid.tsx"];
  const examples = await Promise.all(files.map(async file => ({
    file, code: (await readFile(join(import.meta.dir, file), "utf8")).trimEnd(),
  })));
  const menu = await excerpt("Mailboxes.tsx", node =>
    ts.isJsxElement(node) && node.openingElement.tagName.getText() === "Menu" &&
    ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText() === "SidebarItem");
  const search = await excerpt("controls.tsx", node =>
    ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "TextField");
  const dir = join(import.meta.dir, "../src/generated");
  const path = join(dir, "library.json");
  const json = JSON.stringify({ examples, menu, search });
  await mkdir(dir, { recursive: true });
  if (await Bun.file(path).text().catch(() => "") === json) return;
  if (verify) throw Error("Generated Library examples changed between builds");
  await writeFile(path, json);
}

if (import.meta.main) await prepareLibrary();
