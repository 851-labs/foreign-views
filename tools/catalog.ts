// Extract the public JSX shape once. Neither renderer loads the TypeScript compiler.
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { InterfaceDeclaration, Symbol as TSSymbol, Type } from "typescript";
import { kindsByName } from "../packages/core/src/components";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { check: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});
if (values.help) {
  console.log("bun run catalog [--check]\n\nGenerate component descriptions, or use --check to verify them without writing.");
  process.exit(0);
}

const { default: ts } = await import("typescript");
const path = resolve(import.meta.dir, "../packages/core/src/components.ts");
const program = ts.createProgram([path], {
  module: ts.ModuleKind.Preserve, target: ts.ScriptTarget.ESNext, types: [],
  strict: true, skipLibCheck: true, noEmit: true,
});
const source = program.getSourceFile(path)!;
const checker = program.getTypeChecker();
function getInterface(name: string) {
  const declaration = source.statements.find((n): n is InterfaceDeclaration =>
    ts.isInterfaceDeclaration(n) && n.name.text === name);
  if (!declaration) throw Error("Cannot find " + name);
  return declaration;
}
const common = getInterface("Style"), components = getInterface("ComponentProps");

function describe(symbol: TSSymbol) {
  const type = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(symbol, components));
  if (type.flags & ts.TypeFlags.Any) throw Error("Could not resolve type for " + symbol.name);
  const flags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.InTypeAlias;
  const text = checker.typeToString(type, components, flags)
    .replace("Child & {}", "Child").replaceAll("Float32Array<ArrayBufferLike>", "Float32Array");
  const doc = ts.displayPartsToString(symbol.getDocumentationComment(checker));
  const choices = type.isUnion() && type.types.every(t => t.isStringLiteral())
    ? type.types.map(t => t.value) : undefined;
  return JSON.stringify({ type: text, required: !(symbol.flags & ts.SymbolFlags.Optional), doc: doc || undefined, choices });
}

function props(type: Type, indent: string, shared = new Map<string, string>()) {
  const own = new Map(type.getProperties().map(s => [s.name, describe(s)]));
  for (const [key, entry] of shared) {
    if (key === "bindProps" && entry !== own.get(key)) continue;
    if (entry !== own.get(key)) throw Error("Unexpected style override for " + key);
    own.delete(key);
  }
  return [...own].map(([name, value]) => indent + name + ": " + value + ",");
}

const style = checker.getTypeAtLocation(common);
const shared = new Map(style.getProperties().map(s => [s.name, describe(s)]));
const lines = [
  "// Generated from ComponentProps and Style by bun run catalog.",
  "export const style = {",
  ...props(style, "  "),
  "};",
  "export const components = {",
];
for (const symbol of checker.getTypeAtLocation(components).getProperties()) {
  const name = symbol.name;
  if (!Object.hasOwn(kindsByName, name)) throw Error("Missing host tag for " + name);
  const type = checker.getTypeOfSymbolAtLocation(symbol, components);
  lines.push("  " + name + ": {", ...props(type, "    ", shared), "  },");
}
const result = [...lines, "};", ""].join("\n");
const output = resolve(import.meta.dir, "../packages/core/src/component-data.generated.ts");
if (values.check) {
  if (!await Bun.file(output).exists() || result !== await Bun.file(output).text())
    throw Error("Stale component descriptions. Run bun run catalog");
} else await Bun.write(output, result);
console.log(Object.keys(kindsByName).length + " component descriptions · " + shared.size + " shared properties");
