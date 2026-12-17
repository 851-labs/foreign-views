import ts from "typescript";
import type { ApiPage } from "../../src/reference/model";

// Read the actual option declarations and argument comparisons. A spelling
// that survives only in a comment, help text or child process is insufficient.
function options(path: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const flags = new Set<string>();
  let allowed: Set<string> | undefined;
  function allowList(array: ts.ArrayLiteralExpression) {
    allowed = new Set(array.elements.filter(ts.isStringLiteral).map(n => n.text).filter(name => name.startsWith("--")));
  }
  function literal(node: ts.Node) {
    if (ts.isStringLiteral(node) && /^--[a-z-]+=?$/.test(node.text)) flags.add(node.text.replace(/=$/, ""));
  }
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const method = node.expression.getText(file);
      if (method === "parseArgs") {
        const object = node.arguments[0];
        if (!ts.isObjectLiteralExpression(object)) throw Error("Expected inline CLI options in " + path);
        for (const prop of object.properties) {
          if (!ts.isPropertyAssignment(prop) || prop.name.getText(file) !== "options" || !ts.isObjectLiteralExpression(prop.initializer)) continue;
          for (const item of prop.initializer.properties) {
            if (!ts.isPropertyAssignment(item) || !(ts.isIdentifier(item.name) || ts.isStringLiteral(item.name)))
              throw Error("Expected a literal CLI option in " + path);
            flags.add("--" + item.name.text);
          }
        }
      }
      if (["process.argv.includes", "args.includes", "arg.startsWith", "a.startsWith"].includes(method))
        node.arguments.forEach(literal);
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "includes" &&
          ts.isArrayLiteralExpression(node.expression.expression) && node.arguments[0]?.getText(file) === "args[0]")
        allowList(node.expression.expression);
    }
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "flags" && node.initializer && ts.isArrayLiteralExpression(node.initializer))
      allowList(node.initializer);
    if (ts.isBinaryExpression(node) && ["arg", "x", "folder", "args[0]"].includes(node.left.getText(file))) literal(node.right);
    if (ts.isRegularExpressionLiteral(node)) {
      const choices = /^\/\^--\(([a-z|]+)\)\$\/$/.exec(node.text);
      if (choices) for (const name of choices[1].split("|")) flags.add("--" + name);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  // A flag used later in the script is unreachable if its allowlist rejects it.
  return allowed ?? flags;
}

export async function checkCommandFlags(pages: ApiPage[], read: (path: string) => Promise<string>) {
  const documented = new Map<string, Set<string>>();
  for (const page of pages) for (const { entries } of page.sections) for (const entry of entries) {
    const text = [entry.signature, entry.summary, ...(entry.details ?? []), ...(entry.examples ?? []).flatMap(e => [e.code, e.note])].join(" ");
    const found = text.match(/--[a-z][a-z-]*/g) ?? [];
    if (!found.length || entry.name.startsWith("bun run --cwd ")) continue;
    // Check suites can translate public options into several internal commands.
    // Their signatures come directly from the dispatcher's option declarations.
    if (entry.name.startsWith("bun run check ")) {
      const allowed = new Set(entry.signature?.match(/--[a-z][a-z-]*/g));
      for (const name of found) if (!allowed.has(name)) throw Error("Stale command flag " + entry.name + " " + name);
      continue;
    }
    const path = entry.source!;
    if (!documented.has(path)) documented.set(path, new Set());
    for (const flag of found) documented.get(path)!.add(flag);
  }
  await Promise.all([...documented].map(async ([path, names]) => {
    const flags = options(path, await read(path));
    for (const name of names) if (!flags.has(name)) throw Error("Stale command flag " + path + " " + name);
    for (const name of flags) if (!names.has(name)) throw Error("Undocumented command flag " + path + " " + name);
  }));
}
