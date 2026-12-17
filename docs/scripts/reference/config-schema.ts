import { readFile } from "node:fs/promises";
import ts from "typescript";

const root = new URL("../../../", import.meta.url);
export const readConfigSource = (path: string) => readFile(new URL(path, root), "utf8");

// Keep one entry per parser object. The SwiftUI argument reader accepts two
// extra keys only inside a modifier. Array suffixes describe the JSON path.
const parsers = {
  "packages/core/src/generator.ts": {
    m: "", item: "packages[]", v: "views[]", s: "services[]", method: "services[].methods.*",
  },
  "packages/core/src/swiftui-generator.ts": {
    input: "views[].initializer", arg: "views[].initializer.arguments[]", item: "views[].initializer.modifiers[]",
  },
  "packages/core/src/control-generator.ts": {
    control: "views[].control", mapping: "views[].control.properties[]",
  },
};

export type ConfigObject = { source: string; fields: string[] };

function strings(array: ts.Expression): string[] {
  if (!ts.isArrayLiteralExpression(array)) throw Error("Expected a manifest key list");
  return array.elements.map(key => {
    if (!ts.isStringLiteral(key)) throw Error("Expected a literal manifest key");
    return key.text;
  });
}

/** Read the actual input guards, before parseModule supplies defaults and
 * generated fields such as contract. Never evaluate a manifest as program text. */
export async function configObjects(read = readConfigSource) {
  const objects = new Map<string, ConfigObject>();
  async function inspect(path: string, fields?: Record<string, string>) {
    const file = ts.createSourceFile(path, await read(path), ts.ScriptTarget.Latest, true);
    function add(prefix: string, node: ts.Node, names: string[]) {
      const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
      const source = path + "#L" + line;
      if (prefix === undefined || objects.has(prefix)) throw Error("Unclassified manifest guard at " + source);
      objects.set(prefix, { source, fields: names });
    }
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node)) {
        const call = node.expression.getText(file);
        const [input, list] = node.arguments;
        if (!fields && call === "Object.keys(config).some") {
          // foreign-views.json uses an inline exclusion instead of keys().
          if (!ts.isArrowFunction(input) || !ts.isBinaryExpression(input.body) ||
              input.body.operatorToken.kind !== ts.SyntaxKind.ExclamationEqualsEqualsToken ||
              !ts.isStringLiteral(input.body.right)) throw Error("Review the foreign-views.json field guard");
          add("project", node, [input.body.right.text]);
        }
        if (fields && (call === "keys" || call === "record")) {
          const id = call === "keys" ? input.getText(file) :
            ts.isVariableDeclaration(node.parent) ? "control" : "mapping";
          if (id === "arg" && ts.isArrayLiteralExpression(list)) {
            const items = list.elements.filter(ts.isStringLiteral).map(key => key.text);
            const last = list.elements.at(-1);
            if (!last || !ts.isSpreadElement(last) || !ts.isParenthesizedExpression(last.expression) ||
                !ts.isConditionalExpression(last.expression.expression) || items.length + 1 !== list.elements.length)
              throw Error("Review the SwiftUI argument fields");
            const { whenTrue, whenFalse } = last.expression.expression;
            add(fields[id], node, [...items, ...strings(whenFalse)]);
            add("views[].initializer.modifiers[].arguments[]", node, [...items, ...strings(whenTrue)]);
          } else add(fields[id], node, strings(list));
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }
  await inspect("tools/cli/modules.ts");
  for (const [path, fields] of Object.entries(parsers)) await inspect(path, fields);
  return objects;
}
