import ts from "typescript";
import type { ApiEntry } from "../../src/reference/model";
import { local, location, type Binding } from "./ts-source";
import { memberSummary } from "./ts-members";

const flags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const print = (node: ts.Node) => printer.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile())
  .replace(/^ +/gm, spaces => " ".repeat(spaces.length / 2)).replace(/^export /, "").replace(/;$/, "");
const distinct = (items: string[]) => [...new Set(items)];
const block = (items: string[]) => distinct(items).join("\n");
const hidden = ts.ModifierFlags.Private | ts.ModifierFlags.Protected;
function visible(d: ts.Declaration) {
  const name = (d as ts.NamedDeclaration).name;
  return local(d) && !(ts.getCombinedModifierFlags(d) & hidden) && (!name || !ts.isPrivateIdentifier(name));
}
const docs = (s: ts.Symbol, checker: ts.TypeChecker) => ts.displayPartsToString(s.getDocumentationComment(checker)).trim();

function owner(d: ts.Declaration) {
  for (let node: ts.Node = d.parent; node; node = node.parent) {
    if (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) || ts.isFunctionDeclaration(node)) return node.name?.text;
  }
}

function header(d: ts.ClassDeclaration | ts.InterfaceDeclaration) {
  const args = d.typeParameters?.map(p => print(p)).join(", ");
  const base = d.heritageClauses?.map(p => print(p).trim()).join(" ");
  return (ts.isClassDeclaration(d) ? "class " : "interface ") + d.name!.text +
    (args ? "<" + args + ">" : "") + (base ? " " + base : "");
}

// Use the public indexed type in place of expanded anonymous factory classes.
// The constructor signature tells us whether props are optional. A stack or
// navigation item additionally accepts its children as the first argument.
function factory(item: Binding, signature: string) {
  const indexed = (item.endpoint.name === "swiftui" ? "SwiftUIProps" : "ComponentProps<never>") +
    "[" + JSON.stringify(item.name) + "]";
  const container = signature.startsWith("(children:");
  const props = container ? 'Omit<' + indexed + ', "children">' : indexed;
  const prefix = container ? "children: readonly View[], " : "";
  const optional = /(?:\(|, )props\?:/.test(signature);
  if (!/(?:\(|, )props\??:/.test(signature)) throw Error("Check constructor for " + item.id);
  return { props, signature: "new " + item.name + "(" + prefix + "props" + (optional ? "?" : "") + ": " + props + ")" };
}

// Keep short, file-local aliases (e.g. Subscribe) readable at the point of
// use. Include the definitions of recursive and generic helpers once with the
// parent declaration. Only real package exports should receive their own IDs.
function supportTypes(checker: ts.TypeChecker, exported: ReadonlySet<ts.Symbol>) {
  const definitions = new Map<string, string>();
  const resolving = new Set<ts.Symbol>();
  function expand(signature: string, context: ts.Node) {
    if (!local(context)) return signature;
    if (signature.includes('import("./')) {
      // A relative path like ./menu is private to the SDK source file.
      // Only use the shorter name when the type is itself a public export.
      function shorten(node: ts.Node) {
        if (ts.isImportTypeNode(node) && node.qualifier) {
          const target = checker.getSymbolAtLocation(node.qualifier);
          if (target && exported.has(target)) signature = signature.replaceAll(node.getText(), node.qualifier.getText());
        } else ts.forEachChild(node, shorten);
      }
      shorten(context);
    }
    // Parse just the displayed text so quoted names and template literal
    // types cannot hide references or cause substitutions in string values.
    const parsed = ts.createSourceFile("declaration.ts", signature, ts.ScriptTarget.Latest);
    let start = 0, result = "";
    function visit(node: ts.Node): void {
      if (!ts.isIdentifier(node)) return ts.forEachChild(node, visit);
      if (!/^[A-Z]/.test(node.text)) return;
      const name = node.text;
      const location = ts.isFunctionDeclaration(context) && context.body ? context.body : context;
      const ref = checker.resolveName(name, location, ts.SymbolFlags.Type, false);
      const symbol = ref && (ref.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(ref) : ref);
      if (!symbol || exported.has(symbol) || resolving.has(symbol)) return;
      const decl = symbol.declarations?.[0];
      if (!decl || !local(decl) || !ts.isTypeAliasDeclaration(decl) && !ts.isInterfaceDeclaration(decl)) return;
      if (ts.isModuleBlock(decl.parent)) return;
      resolving.add(symbol);
      if (ts.isTypeAliasDeclaration(decl) && !decl.typeParameters && (
        ts.isTypeReferenceNode(decl.type) && decl.type.typeArguments?.length === 1 ||
        ts.isFunctionTypeNode(decl.type) || ts.isBlock(decl.parent)
      )) {
        result += signature.slice(start, node.getStart(parsed)) + expand(print(decl.type), decl);
        start = node.end;
      } else if (!definitions.has(name)) {
        definitions.set(name, expand(print(decl), decl));
      }
      resolving.delete(symbol);
    }
    visit(parsed);
    return result + signature.slice(start);
  }
  function append(signature: string) {
    return definitions.size ? signature + "\n\n// Local types\n" + [...definitions.values()].join("\n") : signature;
  }
  return { expand, append };
}

export function renderType(checker: ts.TypeChecker, item: Binding, exported: ReadonlySet<ts.Symbol>) {
  const support = supportTypes(checker, exported);
  const { name, declaration: d, symbol, endpoint } = item;
  const value = checker.getTypeOfSymbolAtLocation(symbol, d);
  const type = item.kind === "type" ? checker.getDeclaredTypeOfSymbol(symbol) : value;
  const text = (t: ts.Type) => {
    const raw = checker.typeToString(t, d, flags);
    if (!raw.startsWith("{") || raw.length < 120) return raw;
    const source = ts.createSourceFile("inferred.ts", "type T = " + raw, ts.ScriptTarget.Latest, true);
    const node = source.statements[0];
    return ts.isTypeAliasDeclaration(node) ? print(node.type) : raw;
  };
  const call = (s: ts.Signature) => {
    const raw = checker.signatureToString(s, d, flags);
    const result = s.getReturnType();
    if (!raw.includes("): {") || raw.length < 120) return raw;
    const suffix = checker.typeToString(result, d, flags);
    return raw.endsWith(suffix) ? raw.slice(0, -suffix.length) + text(result) : raw;
  };
  const constructs = (item.kind === "type" ? [] : type.getConstructSignatures()).filter(s => {
    const decl = s.getDeclaration();
    return !decl || !(ts.getCombinedModifierFlags(decl) & hidden);
  });
  const members: ApiEntry[] = [];
  const terms: string[] = [];
  const factoryClass = ts.isVariableDeclaration(d) && constructs.length &&
    (item.source.includes("appkit/src/navigation.ts") || endpoint.specifier === "@foreign-views/swiftui")
    ? factory(item, call(constructs[0])) : undefined;
  const baseClass = ts.isClassDeclaration(d) ? d.heritageClauses?.[0]?.types[0] : undefined;
  const classProps = baseClass?.typeArguments?.[0];
  const props = factoryClass?.props ?? (classProps && (
    /^ModuleView</.test(print(baseClass!)) ? "NativeProps<" + print(classProps) + ">" : print(classProps)
  ));

  function signature(): string {
    if (item.kind === "type" && ts.isVariableDeclaration(d)) return "const " + name + ": " + text(value);
    if (item.kind === "export=") {
      // Search the names in the delegated client without making them SDK declarations.
      terms.push(...value.getProperties().map(p => p.name).sort());
      return "const " + name + ": " + text(value) + "\nexport = " + name;
    }
    if (ts.isSourceFile(d)) {
      if (!item.namespace) throw Error("Missing namespace import for " + item.id);
      return "export * as " + name + " from " + JSON.stringify(item.namespace);
    }
    if (ts.isModuleDeclaration(d)) return "namespace " + name;
    if (ts.isClassDeclaration(d) || ts.isInterfaceDeclaration(d)) return header(d);
    if (ts.isTypeAliasDeclaration(d)) return print(d);
    if (factoryClass) return factoryClass.signature;
    if (ts.isFunctionDeclaration(d)) return block(type.getCallSignatures().map(s => "function " + name + call(s)));
    if (ts.isVariableDeclaration(d) && d.initializer && ts.isAsExpression(d.initializer)) {
      if (d.initializer.type.getText() !== "const") return "const " + name + ": " + print(d.initializer.type);
      if (ts.isObjectLiteralExpression(d.initializer.expression) || ts.isArrayLiteralExpression(d.initializer.expression))
        return "const " + name + " = " + d.initializer.getText();
    }
    if (endpoint.renderer && ts.isVariableDeclaration(d) && d.initializer && ts.isCallExpression(d.initializer) &&
        d.initializer.expression.getText() === "hostComponent") {
      const shape = 'ComponentProps<' + (endpoint.renderer === "react" ? "ReactNode" : "JSX.Element") + '>["' + name + '"]';
      return "const " + name + ": " + (endpoint.renderer === "react"
        ? "ComponentType<" + shape + ">" : "(props: " + shape + " & { ref?: Ref<Instance> }) => JSX.Element");
    }
    const declared = ts.isVariableDeclaration(d) && d.type ? print(d.type) : text(type);
    return "const " + name + ": " + declared;
  }

  function property(member: ts.Symbol, declared: ts.Declaration, t: ts.Type) {
    const key = member.name;
    const definingType = owner(declared);
    const optional = (member.flags & ts.SymbolFlags.Optional) !== 0;
    if (name === "SummaryListProps") {
      if (key === "actions") return "actions?: readonly SummaryAction[]";
      if (key === "onAction") return 'onAction?: (value: NativeRecord<typeof summaryList, "Chosen">) => void';
    }
    const isStatic = !!(ts.getCombinedModifierFlags(declared) & ts.ModifierFlags.Static);
    const readOnly = !!(ts.getCombinedModifierFlags(declared) & ts.ModifierFlags.Readonly);
    const head = (isStatic ? "static " : "") + key + (optional ? "?" : "");
    const instance = factoryClass ? "this" : name;
    if (definingType === "View" && props) {
      if (key === "set") return "set(patch: Partial<" + props + ">): this";
      if (key === "props") return "get props(): Readonly<" + props + ">";
      if (key === "setChildren") return "setChildren(children: readonly View[]): this";
    }
    const accessors = member.declarations?.filter(a => visible(a) && ts.isAccessor(a));
    if (accessors?.length) {
      return block(accessors.map(a => ts.isSetAccessor(a) ? "set " + head + "(" + print(a.parameters[0]) + ")"
        : "get " + head + "(): " + text(t)));
    }
    const nonNull = checker.getNonNullableType(t);
    if (ts.isMethodDeclaration(declared) || ts.isMethodSignature(declared)) {
      return block(nonNull.getCallSignatures().map(s => head + call(s)
        .replace(/\w+<"[^"]+">\.\(Anonymous class\)/g, instance)));
    }
    const annotated = member.declarations?.length === 1 && (ts.isPropertySignature(declared) || ts.isPropertyDeclaration(declared) || ts.isParameter(declared)) &&
      declared.type && (!definingType || definingType === name || key === "kind");
    const body = annotated ? print(declared.type!) : optional ? text(t).replace(/ \| undefined$/, "") : text(t);
    return (readOnly ? "readonly " : "") + head + ": " + body;
  }

  function addMembers(t: ts.Type, returned = false) {
    // A union's common keys omit fields that are required on only one branch
    // (e.g. Query.id). Collect those too, without traversing built-in prototypes.
    const branches = t.isUnion() ? [...t.types] : [t];
    // An unresolved conditional in a generic type contributes no properties
    // to getProperties(). Walk only its result shapes, never the constraint
    // (e.g. NativeProps exposes data when binary is true, not binary itself).
    function conditionalShapes(node: ts.TypeNode, guarded = false) {
      if (ts.isParenthesizedTypeNode(node)) conditionalShapes(node.type, guarded);
      else if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node))
        node.types.forEach(type => conditionalShapes(type, guarded));
      else if (ts.isConditionalTypeNode(node)) {
        conditionalShapes(node.trueType, true);
        conditionalShapes(node.falseType, true);
      } else if (guarded && ts.isTypeLiteralNode(node)) branches.push(checker.getTypeAtLocation(node));
    }
    if (!returned && ts.isTypeAliasDeclaration(d)) conditionalShapes(d.type);
    const fields = new Map<string, ts.Symbol[]>();
    for (const branch of branches) {
      if (!(branch.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection))) continue;
      for (const property of branch.getProperties()) {
        if (!property.declarations?.some(visible)) continue;
        const list = fields.get(property.name) ?? [];
        if (!list.includes(property)) list.push(property);
        fields.set(property.name,list);
      }
    }
    for (const [key, list] of fields) {
      const common = t.getProperty(key);
      const selected = common?.declarations?.some(visible) ? [common] : list;
      const declaration = selected[0].declarations!.find(visible)!;
      const parent = owner(declaration);
      const method = ts.isMethodSignature(declaration) || ts.isMethodDeclaration(declaration);
      const optional = !!(selected[0].flags & ts.SymbolFlags.Optional);
      const role = returned ? "Result" : !common ? t.isUnion() ? "Variant field" : "Conditional" :
        ts.isAccessor(declaration) ? "Accessor" :
        method ? "Method" : optional ? "Optional" : "Property";
      const signature = block(selected.map(m => {
        const decl = m.declarations!.find(visible)!;
        return support.expand(property(m, decl, checker.getTypeOfSymbolAtLocation(m,d)), decl);
      }));
      const inherited = parent && parent !== name && !returned && (ts.isClassDeclaration(declaration.parent) ||
        ts.isInterfaceDeclaration(declaration.parent) || ts.isClassDeclaration(declaration.parent.parent));
      const summary = docs(selected[0], checker) || memberSummary(item, key, parent, signature);
      const qualifiers = [name + "." + key];
      if (inherited) qualifiers.push(parent + "." + key);
      if (returned) qualifiers.push(name + "()." + key);
      members.push({ key, name: key, role: inherited ? "From " + parent : role, signature, summary,
        source: location(declaration), terms: qualifiers });
    }
  }

  if (ts.isModuleDeclaration(d)) {
    for (const child of checker.getExportsOfModule(symbol)) {
      const decl = child.declarations?.find(visible);
      if (!decl) continue;
      const signature = support.expand(print(decl), decl);
      members.push({ key: child.name, name: child.name, source: location(decl), role: "Type", signature,
        summary: docs(child, checker) || memberSummary(item, child.name, name, signature),
        terms: [name + "." + child.name] });
    }
  } else if (constructs.length) {
    const constructor = constructs[0].getDeclaration();
    const signature = factoryClass?.signature ?? block(constructs.map(s => {
      const type = call(s);
      return support.expand("new " + name + type.slice(0, type.lastIndexOf("): ") + 1), s.getDeclaration() ?? d);
    }));
    members.push({ key: "constructor", name: "constructor", role: "Constructor", signature,
      summary: memberSummary(item, "constructor", name, signature), terms: [name + ".constructor", "new " + name],
      source: constructor && local(constructor) ? location(constructor) : item.source });
    addMembers(constructs[0].getReturnType());
    addMembers(type); // Public static members.
  } else if (item.kind !== "export=") {
    addMembers(type);
    // Anonymous object results are part of the callable contract. Named
    // return types have their own entry and should not be duplicated here.
    if (ts.isFunctionDeclaration(d)) {
      const signature = type.getCallSignatures()[0];
      const returnType = signature?.getReturnType();
      const result = returnType && checker.getNonNullableType(checker.getAwaitedType(returnType) ?? returnType);
      if (result && ["__object","__type"].includes(result.getSymbol()?.name ?? "")) addMembers(result, true);
    }
  }
  const role = item.kind === "export=" ? "Client facade" : item.external ? "Upstream helper" :
    item.kind === "type" && symbol.flags & ts.SymbolFlags.Value ? "Type only" :
    ts.isClassDeclaration(d) ? "Class" : factoryClass ? "Constructor" :
    ts.isFunctionDeclaration(d) ? "Function" : ts.isInterfaceDeclaration(d) ? "Interface" :
    ts.isModuleDeclaration(d) ? "Namespace" : ts.isSourceFile(d) ? "Tag namespace" : item.kind === "type" ? "Type" : "Value";
  return { role, signature: support.append(support.expand(signature(), d)), members: members.length ? members : undefined, terms };
}
