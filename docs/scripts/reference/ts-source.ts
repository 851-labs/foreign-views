import { readFileSync, readdirSync } from "node:fs";
import { relative, resolve } from "node:path";
import ts from "typescript";
import { nativePackage } from "../../../packages/core/src/native-paths";
import { memberId, pageId } from "../../src/reference/model";

const root = resolve(import.meta.dir, "../../..");
const relativePath = (name: string) => relative(root, name).replaceAll("\\", "/");
export const local = (node: ts.Node) => relativePath(node.getSourceFile().fileName).startsWith("packages/");

export function location(node: ts.Node) {
  const file = node.getSourceFile();
  const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  return relativePath(file.fileName) + "#L" + line;
}

export interface Endpoint {
  name: string;
  specifier: string;
  path: string;
  file: string;
  renderer?: "react" | "solid";
}
export interface Binding {
  name: string;
  endpoint: Endpoint;
  id: string;
  kind: "type" | "value" | "export=";
  declaration: ts.Declaration;
  symbol: ts.Symbol;
  source: string;
  external: boolean;
  namespace?: string;
}

// The checker resolves an export star directly to the symbol in the target
// file, discarding whether the intervening statement was `export type *`.
// Follow the module graph before offering a runtime import to a reader.
function runtimePath(checker: ts.TypeChecker, file: ts.SourceFile, item: ts.Symbol, seen = new Set<ts.SourceFile>()): boolean {
  if (seen.has(file)) return false;
  seen.add(file);
  const own = item.declarations?.find(d => d.getSourceFile() === file);
  if (own) {
    if (ts.isTypeOnlyImportOrExportDeclaration(own)) return false;
    if (!ts.isExportSpecifier(own) || !own.parent.parent.moduleSpecifier) return true;
    const next = checker.getSymbolAtLocation(own.parent.parent.moduleSpecifier);
    const name = (own.propertyName ?? own.name).text;
    const target = next && checker.getExportsOfModule(next).find(s => s.name === name);
    const source = next?.declarations?.find(ts.isSourceFile);
    // An export assignment (the Solid runtime) declares properties on its
    // value rather than named bindings on the module.
    return !source || !target || runtimePath(checker, source, target, seen);
  }
  return file.statements.some(st => {
    if (!ts.isExportDeclaration(st) || st.isTypeOnly || st.exportClause || !st.moduleSpecifier) return false;
    const module = checker.getSymbolAtLocation(st.moduleSpecifier);
    const source = module?.declarations?.find(ts.isSourceFile);
    return !!source && checker.getExportsOfModule(module!).includes(item) && runtimePath(checker, source, item, seen);
  });
}

function entryPoints(): Endpoint[] {
  const entries: Endpoint[] = [];
  for (const dir of readdirSync(resolve(root, "packages"), { withFileTypes: true }).sort((a,b) => compare(a.name,b.name))) {
    if (!dir.isDirectory() || dir.name.startsWith(".")) continue;
    const prefix = "packages/" + dir.name;
    const manifest = JSON.parse(readFileSync(resolve(root, prefix, "package.json"), "utf8"));
    if (manifest.name !== "@foreign-views/" + dir.name) throw Error("Check the package name in " + prefix);
    // The root Swift package supplies the public API for this workspace.
    if (prefix === nativePackage && manifest.private && manifest.exports === undefined) continue;
    for (const [key, file] of Object.entries(manifest.exports)) {
      if ((key !== "." && !/^\.\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(key)) || typeof file !== "string" || !file.startsWith("./src/"))
        throw Error("Unclassified export mapping " + manifest.name + " " + key);
      const specifier = manifest.name + key.slice(1);
      const renderer = key === "./react" ? "react" : key === "./solid" ? "solid" : undefined;
      entries.push({ specifier, name: dir.name, path: "api/packages/" + dir.name + key.slice(1), file: prefix + file.slice(1), renderer });
    }
  }
  return entries;
}

export const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

// Read the package graph, never execute the SDK. In particular, a renderer can
// import native bindings or install reactive state when evaluated at runtime.
export function readExports(readFile: ts.CompilerHost["readFile"] = ts.sys.readFile) {
  const endpoints = entryPoints();
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
  const { options, errors } = ts.convertCompilerOptionsFromJson(config.config?.compilerOptions ?? {}, root);
  for (const issue of [config.error, ...errors]) {
    if (issue) throw Error(ts.flattenDiagnosticMessageText(issue.messageText, "\n"));
  }
  const host = ts.createCompilerHost(options);
  host.readFile = readFile;
  const files = [...endpoints.map(e => e.file), ...config.config.files];
  const program = ts.createProgram([...new Set(files)].map(f => resolve(root, f)), options, host);
  for (const issue of program.getSyntacticDiagnostics()) {
    throw Error((issue.file ? relativePath(issue.file.fileName) + " " : "") +
      ts.flattenDiagnosticMessageText(issue.messageText, "\n"));
  }
  const checker = program.getTypeChecker();
  const groups = new Map<ts.Symbol, Binding[]>();
  for (const endpoint of endpoints) {
    const file = program.getSourceFile(resolve(root, endpoint.file));
    const module = file && checker.getSymbolAtLocation(file);
    if (!file || !module) throw Error("Missing public entry point " + endpoint.specifier);

    function register(symbol: ts.Symbol, name: string, kind: Binding["kind"], at: ts.Declaration | undefined) {
      const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
      if (!declaration || !at) throw Error("Unresolved export " + endpoint.specifier + "#" + name);
      // The public contract for a dependency starts at our actual re-export.
      const external = !local(declaration);
      const source = location(external || kind === "export=" ? at : declaration);
      const id = memberId(pageId(endpoint.path), name);
      const namespace = ts.isSourceFile(declaration) ? endpoints.find(e => e.file === relativePath(declaration.fileName))?.specifier : undefined;
      const binding = { name, endpoint, id, kind, symbol, declaration, external, source, namespace };
      const group = groups.get(symbol) ?? [];
      group.push(binding);
      groups.set(symbol, group);
    }

    for (const item of checker.getExportsOfModule(module)) {
      const symbol = item.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(item) : item;
      const value = symbol.flags & ts.SymbolFlags.Value && runtimePath(checker, file, item);
      register(symbol, item.name, value ? "value" : "type", item.declarations?.[0]);
    }
    // An export assignment delegates to a complete runtime object. Its
    // properties aren't named exports owned by Foreign Views.
    for (const statement of file.statements) {
      if (!ts.isExportAssignment(statement) || !statement.isExportEquals) continue;
      const symbol = checker.getSymbolAtLocation(statement.expression);
      if (!symbol) throw Error("Unresolved module assignment in " + endpoint.specifier);
      register(symbol, symbol.name, "export=", statement);
    }
  }
  return { checker, groups, endpoints };
}

// Prefer the package that owns a declaration. Two JSX paths point at the
// same source file, so use the path matching the actual filename first.
export function canonical(group: Binding[]) {
  function rank(item: Binding) {
    if (item.source.startsWith(item.endpoint.file + "#")) {
      const file = item.endpoint.file.split("/").pop()!.replace(/\.tsx?$/, "");
      return item.endpoint.path.endsWith("/" + file) ? 0 : 1;
    }
    return item.source.startsWith("packages/" + item.endpoint.name + "/") ? 2 : 3;
  }
  // An alphabetically earlier alias must not replace the declaration's
  // actual spelling as the canonical anchor or editorial key.
  const renamed = (item: Binding) => Number(item.name !== item.symbol.name);
  return group.slice().sort((a,b) => rank(a) - rank(b) || renamed(a) - renamed(b) || compare(a.id,b.id))[0];
}
