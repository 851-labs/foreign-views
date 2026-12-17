// FV-07. A conservative source-to-source experiment on isolated copies of
// Pulse. This code never runs in the SDK, the normal compiler or an app build.
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import ts from "typescript";

type JSX = ts.JsxElement | ts.JsxSelfClosingElement;
type Template = {
  tag: string;
  args: string[];
  children: Template[];
};
type Adapter = "react" | "solid";
const pure = new Set(["Text", "Symbol", "VStack", "HStack", "ZStack", "Spacer", "Divider"]);

function primitive(value: ts.Node) {
  return ts.isStringLiteral(value) || ts.isNumericLiteral(value) || value.kind === ts.SyntaxKind.TrueKeyword ||
    value.kind === ts.SyntaxKind.FalseKeyword;
}

export function compileStatic(path: string, modelPath: string, renderer: Adapter) {
  // Use declarations to distinguish a named import from a shadowing local.
  // Treat only exported const primitives in the known score module as static.
  const program = ts.createProgram([path, modelPath], {
    jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest, noLib: true, noResolve: true, types: [],
  });
  const source = program.getSourceFile(path)!, model = program.getSourceFile(modelPath)!;
  const checker = program.getTypeChecker();
  const constants = new Set<string>();
  for (const stmt of model.statements) {
    if (!ts.isVariableStatement(stmt) || !(stmt.declarationList.flags & ts.NodeFlags.Const) ||
        !stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const item of stmt.declarationList.declarations)
      if (ts.isIdentifier(item.name) && item.initializer && primitive(item.initializer)) constants.add(item.name.text);
  }
  function imported(node: ts.Node, module: string) {
    if (!ts.isIdentifier(node)) return;
    const [d] = checker.getSymbolAtLocation(node)?.declarations ?? [];
    if (!d || !ts.isImportSpecifier(d) || d.isTypeOnly) return;
    const decl = d.parent.parent.parent;
    if (ts.isImportDeclaration(decl) && ts.isStringLiteral(decl.moduleSpecifier) && decl.moduleSpecifier.text === module)
      return (d.propertyName ?? d.name).text;
  }

  function template(node: JSX): Template | undefined {
    const head = ts.isJsxElement(node) ? node.openingElement : node;
    const name = imported(head.tagName, "@foreign-views/swiftui/" + renderer);
    if (!name || !pure.has(name)) return;
    const tag = head.tagName.getText(source);
    const args: string[] = [], children: Template[] = [];
    for (const item of head.attributes.properties) {
      if (!ts.isJsxAttribute(item) || !ts.isIdentifier(item.name)) return;
      const key = item.name.text;
      if (!/^[a-z][a-zA-Z0-9]*$/.test(key) || /^(?:ref|key|bind|bindProps|children|on[A-Z].*)$/.test(key)) return;
      const init = item.initializer;
      if (!init) args.push(key + ":true");
      else if (ts.isStringLiteral(init) && !/[&\\\n]/.test(init.text)) args.push(key + ":" + JSON.stringify(init.text));
      else if (ts.isJsxExpression(init) && init.expression) {
        const expr = init.expression;
        const importedConstant = imported(expr, renderer === "react" ? "./model" : "../../pulse/src/model");
        if (!primitive(expr) && !(importedConstant && constants.has(importedConstant))) return;
        args.push(key + ":" + expr.getText(source));
      } else return;
    }
    if (ts.isJsxElement(node)) for (const child of node.children) {
      if (ts.isJsxText(child)) {
        if (!child.text.trim()) continue;
        if (name !== "Text" || /[\n&]/.test(child.text)) return;
        args.push("children:" + JSON.stringify(child.text));
      } else if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
        const next = template(child);
        if (!next || name === "Text") return;
        children.push(next);
      } else return;
    }
    return { tag, args, children };
  }

  const definitions: string[] = [], replacements: { start: number; end: number; value: string }[] = [];
  let hosts = 0;
  function count(t: Template): number { return 1 + t.children.reduce((sum, child) => sum + count(child), 0); }
  function save(value: string) {
    const local = "__fvStatic" + definitions.length;
    if (source.text.includes(local)) throw Error("Template identifier collision");
    definitions.push("const " + local + " = " + value + ";");
    return local;
  }
  function solid(t: Template): string {
    // Cache only props and code. Create each instance inside its current
    // owner, even when the expression is repeated in multiple rows.
    const args = t.args.slice();
    if (t.children.length) args.push("get children(){return [" + t.children.map(solid).join(",") + "]}");
    return t.tag + "(" + save("Object.freeze({" + args.join(",") + "})") + ")";
  }
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const t = template(node);
      if (t) {
        hosts += count(t);
        const code = renderer === "react" ? save(node.getText(source)) : solid(t);
        const child = ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent);
        replacements.push({ start: node.getStart(source), end: node.end, value: child ? "{" + code + "}" : code });
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  const insert = source.statements.filter(ts.isImportDeclaration).at(-1)!.end;
  let code = source.text;
  for (const { start, end, value } of replacements.reverse()) code = code.slice(0, start) + value + code.slice(end);
  return { code: code.slice(0, insert) + "\n" + definitions.join("\n") + "\n" + code.slice(insert),
    templates: replacements.length, hosts };
}

export async function withPulse<T>(run: (pair: Awaited<ReturnType<typeof stage>>[]) => Promise<T>) {
  const base = resolve(import.meta.dir, "../../.build");
  await mkdir(base, { recursive: true });
  const dir = await mkdtemp(join(base, "static-"));
  try {
    const model = join(dir, "pulse/src/model.ts");
    await mkdir(join(dir, "pulse/src"), { recursive: true });
    await mkdir(join(dir, "pulse-solid/src"), { recursive: true });
    await Bun.write(model, Bun.file(resolve(import.meta.dir, "../../apps/pulse/src/model.ts")));
    return await run([await stage(dir, model, "react"), await stage(dir, model, "solid")]);
  } finally { await rm(dir, { recursive: true, force: true }); }
}

async function stage(dir: string, model: string, renderer: Adapter) {
  const app = renderer === "react" ? "pulse" : "pulse-solid";
  const source = join(dir, app, "src");
  const baseline = join(source, "App.tsx"), optimized = join(source, "Optimized.tsx");
  await Bun.write(baseline, Bun.file(resolve(import.meta.dir, "../../apps", app, "src", "App.tsx")));
  const start = performance.now();
  const { code, templates, hosts } = compileStatic(baseline, model, renderer);
  const compileMs = performance.now() - start;
  if (!templates || hosts <= templates || !code.includes("onPress={reset}")) throw Error("Expected nested static JSX and a live handler");
  await Bun.write(optimized, code);
  return { renderer, model, baseline, optimized, templates, hosts, compileMs };
}
