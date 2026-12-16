import { basename, relative } from "node:path";
import { kindsByName } from "./components";

// The compiler has Babel's AST already. Run this pass before the Solid preset
// consumes JSX and before React Refresh inserts any extra lines.
type Name = { type: string; name: string; object?: Name; property?: Name };
type Binding = {
  path: {
    node: { type: string; imported?: Name; init?: { type: string; callee: Name } };
    parent: { source?: { value?: string } };
  };
};
type Opening = {
  node: {
    name: Name; loc?: { start: { line: number; column: number } };
    attributes: { type: string; name?: Name; value?: { type: string; value: string } }[];
  };
  scope: { getBinding(name: string): Binding | undefined };
};
type Program = { traverse(visitors: { JSXOpeningElement(path: Opening): void }): void };

function imported(binding?: Binding) {
  return /^@foreign-views\/(react|solid)$/.test(binding?.path.parent.source?.value ?? "");
}

function host(path: Opening) {
  const name = path.node.name;
  if (name.type === "JSXMemberExpression" && name.object?.type === "JSXIdentifier") {
    const base = path.scope.getBinding(name.object.name);
    return imported(base) && base?.path.node.type === "ImportNamespaceSpecifier" &&
      Object.hasOwn(kindsByName, name.property?.name ?? "");
  }
  if (name.type !== "JSXIdentifier") return false;
  const binding = path.scope.getBinding(name.name);
  if (!binding) return false;
  const node = binding.path.node;
  if (node.type === "ImportSpecifier") return imported(binding) && Object.hasOwn(kindsByName, node.imported?.name ?? "");
  if (node.type === "VariableDeclarator" && node.init?.type === "CallExpression" && node.init.callee.type === "Identifier") {
    const factory = path.scope.getBinding(node.init.callee.name);
    return imported(factory) && factory?.path.node.imported?.name === "nativeComponent";
  }
  return false;
}

export function sourcePlugins(path: string) {
  if (process.env.NODE_ENV === "production" || process.env.FOREIGN_VIEWS_INSPECT !== "1" ||
      process.env.FOREIGN_VIEWS_INSPECT_SOURCES !== "1" || !/\.[jt]sx$/.test(path)) return [];
  const local = relative(process.cwd(), path);
  const file = local.startsWith("../") || local.length > 200 ? basename(path) : local;
  return [{
    visitor: {
      Program(program: Program) {
        program.traverse({
          JSXOpeningElement(path) {
            const start = path.node.loc?.start;
            if (!start || !host(path)) return;
            const value = file + ":" + start.line + ":" + (start.column + 1);
            path.node.attributes.push({ type: "JSXAttribute", name: { type: "JSXIdentifier", name: "sourceLocation" },
              value: { type: "StringLiteral", value } });
          },
        });
      },
    },
  }];
}
