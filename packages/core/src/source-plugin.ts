import { basename, relative } from "node:path";
import { kindsByName } from "./components";
import { toolkitFor, type ComponentName } from "./toolkit";

// The compiler has Babel's AST already. Run this pass before the Solid preset
// consumes JSX and before React Refresh inserts any extra lines.
type Name = { type: string; name: string; object?: Name; property?: Name; computed?: boolean };
type Scope = { getBinding(name: string): Binding | undefined };
type Binding = {
  path: {
    scope: Scope;
    node: { type: string; imported?: Name; init?: { type: string; callee: Name } };
    parent: { source?: { value?: string } };
  };
};
type Opening = {
  node: {
    name: Name; loc?: { start: { line: number; column: number } };
    attributes: { type: string; name?: Name; value?: { type: string; value: string } }[];
  };
  scope: Scope;
};
type Program = { traverse(visitors: { JSXOpeningElement(path: Opening): void }): void };

// Follow named imports (including aliases) and one level of namespace access.
function resolveBinding(scope: Scope, name: Name) {
  const member = name.type === "JSXMemberExpression" || name.type === "MemberExpression";
  const base = member ? name.object : name;
  if (name.computed || (base?.type !== "JSXIdentifier" && base?.type !== "Identifier")) return;
  const binding = scope.getBinding(base.name);
  if (!binding || (member && binding.path.node.type !== "ImportNamespaceSpecifier")) return;
  const { node, parent } = binding.path;
  return { node, scope: binding.path.scope, source: parent.source?.value,
    name: member ? name.property?.name : node.imported?.name };
}

function host(path: Opening) {
  const ref = resolveBinding(path.scope, path.node.name);
  if (!ref) return false;
  const { node, name, source } = ref;
  if (node.type === "VariableDeclarator" && node.init?.type === "CallExpression") {
    const factory = resolveBinding(ref.scope, node.init.callee);
    return factory?.name === "nativeComponent" &&
      (factory.source === "@foreign-views/react" || factory.source === "@foreign-views/solid");
  }
  if (!name || !Object.hasOwn(kindsByName, name)) return false;
  const pkg = "@foreign-views/" + toolkitFor(name as ComponentName);
  return source === pkg + "/react" || source === pkg + "/solid";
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
