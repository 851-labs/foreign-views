import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { nativeSources } from "../../../packages/core/src/native-paths";
import { pageId, type ApiEntry, type ApiPage } from "../../src/reference/model";
import { apps } from "../../src/apps-data";
import { guideLink } from "./related";
import { controls, type Guide } from "./appkit-content";
import { location, readExports, type Binding } from "./ts-source";

const root = resolve(import.meta.dir, "../../..");
const native = nativeSources + "/ForeignViewsNative/";
const api = "@foreign-views/appkit";
const format = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
const pathFor = (name: string) => "api/appkit/" + name
  .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2").replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

function anchor(file: string, text: string) {
  const lines = readFileSync(resolve(root, file), "utf8").split("\n");
  const line = lines.findIndex(l => l.includes(text));
  if (line < 0) throw Error("Missing source for " + text + " in " + file);
  return file + "#L" + (line + 1);
}

function implementations() {
  const registry = readFileSync(resolve(root, native, "BuiltinModules.swift"), "utf8");
  const classes = new Map<string, string>();
  for (const name of ["AppKitContainers", "AppKitControls", "AppKitTable", "PagedTable", "SummaryList"]) {
    const file = native + name + ".swift";
    readFileSync(resolve(root, file), "utf8").split("\n").forEach((line, i) => {
      const match = /final class (\w+):.*\bNative(?:Command)?Component\b/.exec(line);
      if (match) classes.set(match[1], file + "#L" + (i + 1));
    });
  }
  const result = new Map<string, { name: string; source: string }>();
  for (const [, id, name] of registry.matchAll(/registry\.register\("(appkit\.[^"]+)", (\w+)\.self\)/g)) {
    const source = classes.get(name);
    if (!source) throw Error("Unknown AppKit implementation " + name);
    result.set(id, { name, source });
  }
  return result;
}

function verify(label: string, keys: string[], notes: Record<string, unknown> = {}) {
  const missing = keys.filter(key => !notes[key]);
  const stale = Object.keys(notes).filter(key => !keys.includes(key));
  if (missing.length || stale.length) throw Error(label + " missing notes " + missing + ", stale notes " + stale);
}

const shared = {
  layout: "Set point dimensions, growth, visibility and accessibility here. A patch replaces the whole layout object. Use one writer per value when using `bindProps`.",
  menuBar: "Put application menus on the window’s root view only. A child with a menu bar cannot be attached.",
};
const types: Record<string, string> = {
  TableColumn: "Describe a column and its reusable cells.",
  TableRow: "Pair a stable key with a complete set of cell values.",
  PageOptions: "Configure the reader when creating a `PagedRows` source.",
  PageRequest: "Each call to `read` receives one range and its cancellation signal.",
  SummaryRow: "Keep the displayed text in the snapshot. Send read and flag state separately.",
  SummaryMark: "Describe the current status of a row in the snapshot.",
  SummaryAction: "A menu item appears only when all its conditions match the targeted row.",
};

/** Read the same public declarations as the package reference. The class
 * constructor often accepts a different shape from its native descriptor. */
export async function appkitPages(): Promise<ApiPage[]> {
  const { checker, groups } = readExports();
  const bindings = new Map([...groups.values()].flat().filter(b => b.endpoint.specifier === api).map(b => [b.name, b]));
  const swift = implementations();
  const definitions = [...bindings.values()].filter(({ declaration: d }) =>
    ts.isVariableDeclaration(d) && d.initializer && ts.isCallExpression(d.initializer) &&
    d.initializer.expression.getText() === "defineNativeView");
  const used = new Set<string>();
  const pages = Object.entries(controls).map(([title, guide]) => page(title, guide));
  for (const { name } of definitions) if (!used.has(name)) throw Error("Missing AppKit page for " + name);
  if (used.size !== swift.size || used.size !== pages.length) throw Error("Check the AppKit registry and control pages");
  return pages;

  function binding(name: string) {
    const found = bindings.get(name);
    if (!found) throw Error("Missing AppKit export " + name);
    return found;
  }
  function value(item: Binding) {
    return checker.getTypeOfSymbolAtLocation(item.symbol, item.declaration);
  }
  function property(type: ts.Type, name: string, at: ts.Node) {
    const field = type.getProperty(name);
    if (!field) throw Error("Missing property " + name + " at " + location(at));
    return checker.getTypeOfSymbolAtLocation(field, at);
  }
  function describe(field: ts.Symbol, at: ts.Node, summary: string, owner: string): ApiEntry {
    const name = field.name;
    const optional = !!(field.flags & ts.SymbolFlags.Optional);
    const t = checker.getTypeOfSymbolAtLocation(field, at);
    let text = checker.typeToString(t, at, format);
    if (optional) text = text.replace(/ \| undefined$/, "");
    // The checker expands NativeRecord into the entire generic descriptor.
    // Spell the exported alias and the event's actual short object type.
    if (name === "actions") {
      const element = checker.getNonNullableType(t).getNumberIndexType();
      const action = checker.getDeclaredTypeOfSymbol(binding("SummaryAction").symbol);
      if (!element || !checker.isTypeAssignableTo(element, action) || !checker.isTypeAssignableTo(action, element))
        throw Error("Check the summary menu action type");
      text = "readonly SummaryAction[]";
    }
    if (name === "onAction") {
      const arg = checker.getNonNullableType(t).getCallSignatures()[0].getParameters()[0];
      const parts = checker.getTypeOfSymbolAtLocation(arg, at).getProperties().map(p =>
        p.name + ": " + checker.typeToString(checker.getTypeOfSymbolAtLocation(p, at), at, format));
      text = "(value: { " + parts.join(", ") + " }) => void";
    }
    text = text.replace("((value: void) => void)", "() => void").replace(/^\((\(.*\) => void)\)$/, "$1");
    return {
      key: name, name, summary, role: optional ? "Optional" : "Required",
      signature: name + (optional ? "?" : "") + ": " + text,
      source: location(field.declarations?.[0] ?? at), terms: [owner + "." + name],
    };
  }
  function constructor(item: Binding) {
    const signature = value(item).getConstructSignatures()[0];
    const text = checker.signatureToString(signature, item.declaration, format);
    return { signature, display: "new " + item.name + text.slice(0, text.lastIndexOf("): ") + 1) };
  }
  function page(title: string, guide: Guide): ApiPage {
    const item = binding(title), at = item.declaration;
    const base = ts.isClassDeclaration(at) && at.heritageClauses?.[0]?.types[0].typeArguments?.[0];
    if (!base || !ts.isTypeQueryNode(base)) throw Error("Missing descriptor for " + title);
    const descriptor = binding(base.exprName.getText());
    const nativeType = value(descriptor), wire = property(nativeType, "name", at);
    if (!wire.isStringLiteral()) throw Error(title + " must declare a native name");
    const implementation = swift.get(wire.value);
    if (!implementation) throw Error("Unregistered native view " + wire.value);
    used.add(descriptor.name);
    const signature = constructor(item);
    const instance = signature.signature.getReturnType();
    const props = property(instance, "props", at);
    const raw = property(nativeType, "props", at);
    const callbacks = property(nativeType, "events", at);
    const options: ApiEntry[] = [], events: ApiEntry[] = [], managed: ApiEntry[] = [];
    const fields = new Map<string, ts.Symbol>();
    const notes: Record<string, string> = { ...shared, ...guide.fields };
    for (const arg of signature.signature.getParameters()) {
      if (["options", "props", "__0"].includes(arg.name)) {
        for (const field of checker.getTypeOfSymbolAtLocation(arg, at).getProperties())
          if (field.name !== "children") fields.set(field.name, field);
      } else {
        const entry = describe(arg, at, notes[arg.name], title);
        const parameter = arg.valueDeclaration;
        if (parameter && ts.isParameter(parameter) && (parameter.initializer || parameter.questionToken)) {
          entry.role = "Optional argument";
          entry.signature = entry.signature!.replace(/^(\w+):/, "$1?:");
        } else entry.role = "Argument";
        options.push(entry);
      }
    }
    const names = new Set([...fields.keys(), ...props.getProperties().map(p => p.name)]);
    for (const name of names) {
      if (name === "children" || options.some(e => e.key === name)) continue;
      const entry = describe(fields.get(name) ?? props.getProperty(name)!, at, notes[name], title);
      const declaration = (raw.getProperty(name) ?? callbacks.getProperty(name))?.declarations?.[0];
      if (declaration) entry.source = location(declaration);
      entry.terms!.push(descriptor.name + "." + name);
      if (!fields.has(name)) {
        if (name === "layout" || name === "menuBar") {
          entry.role = "Via set";
          options.push(entry);
        } else {
          entry.role = callbacks.getProperty(name) ? "Managed callback" : "Managed";
          managed.push(entry);
        }
      } else if (callbacks.getProperty(name)) {
        entry.role = "Callback";
        events.push(entry);
      } else options.push(entry);
    }
    verify(title + " fields", [...options, ...events, ...managed].map(e => e.key), notes);

    const methods = methodEntries(item, instance, descriptor, guide);
    const helpers = Object.entries(guide.helpers ?? {}).map(([key, summary]) => helper(key, summary));
    const records = Object.entries(guide.records ?? {}).map(([name, fields]) => {
      const type = binding(name);
      const properties = checker.getDeclaredTypeOfSymbol(type.symbol).getProperties();
      verify(name, properties.map(p => p.name), fields);
      return { key: name, name, role: "Type", summary: types[name], source: type.source,
        members: properties.map(p => describe(p, type.declaration, fields[p.name], name)) };
    });
    const sections: ApiPage["sections"] = [
      { key: "create", title: "Create the view", entries: [
        { key: "constructor", name: "constructor", role: "TypeScript", signature: signature.display,
          source: location(signature.signature.getDeclaration()), terms: [title + ".constructor", "new " + title],
          details: title === "NSSegmentedControl" ? ["To name the options in your code, use `ConstructorParameters<typeof NSSegmentedControl>[0]`."] :
            title === "PagedTableView" ? ["Use `NonNullable<ConstructorParameters<typeof PagedTableView>[1]>` for the optional appearance settings."] : undefined,
          summary: nativeType.getProperty("children")
            ? "Pass the child array first, then the options. Only an unattached view can become a child."
            : "This is a leaf view. Mount it as a root or place it in a container." },
      ] },
      { key: "options", title: "Arguments and options", entries: options },
      { key: "events", title: "Events", entries: events },
      { key: "methods", title: "Update the view", entries: methods },
      { key: "helpers", title: "Related functions and data sources", entries: helpers },
      { key: "records", title: "Data types", entries: records },
      { key: "descriptor", title: "Native descriptor", entries: [
        { key: descriptor.name, name: descriptor.name, role: "AppKit", source: descriptor.source,
          signature: "nativeComponent(" + descriptor.name + ")", terms: [wire.value, implementation.name],
          imports: [`import { ${descriptor.name} } from "@foreign-views/appkit";`],
          summary: "For JSX, use `nativeComponent` from the React or Solid adapter. The host registers `" +
            wire.value + "` with Swift’s `" + implementation.name + "`.",
          links: [{ title: "Swift implementation", source: implementation.source },
            { title: "Descriptor type", id: descriptor.id }] },
        ...managed,
      ], summary: managed.length ? "The TypeScript class manages the following descriptor fields for you." : undefined },
    ];
    const app = apps.find(demo => guide.demo[1].startsWith("apps/" + demo.key + "/"));
    if (!app) throw Error("No example app for " + guide.demo[1]);
    const task = title.endsWith("TableView") || title === "SummaryListView" ? guideLink("lists")
      : title === "NSSearchField" ? guideLink("controls") : guideLink("appkit");
    return {
      path: pathFor(title), group: "AppKit", title, summary: guide.summary, details: guide.details,
      source: item.source, terms: [api, descriptor.name, wire.value, implementation.name, ...guide.terms],
      imports: [`import { ${title} } from "@foreign-views/appkit";`],
      context: ["TypeScript", "Bun", "JavaScriptCore", "Swift panels"],
      examples: [guide.example], sections: sections.filter(s => s.entries.length),
      links: [
        task, { id: app.id, title: app.name },
        ...(task.id === guide.guide[1] ? [] : [{ title: guide.guide[0], id: guide.guide[1] }]),
        { title: guide.demo[0], source: anchor(guide.demo[1], guide.demo[2]) },
        { title: "Test the control", source: guide.test },
        { title: title + " class", id: item.id },
        ...guide.related.map(name => ({ title: name, id: pageId(pathFor(name)) })),
      ],
    };
  }

  function methodEntries(item: Binding, instance: ts.Type, descriptor: Binding, guide: Guide) {
    const def = value(descriptor), at = item.declaration;
    const notes: Record<string, string> = {
      set: "Merge a partial update and return this view. Omitted properties keep their previous values.",
      handle: "A mounted view has a numeric handle. Detaching releases it and discards queued input. Reattaching allocates a new handle.",
      ...(def.getProperty("children") ? {
        setChildren: "Replace or reorder the child array. Retained children keep their handles. Detach a child before moving it to another parent.",
      } : {}),
      ...guide.methods,
    };
    const result: ApiEntry[] = [];
    for (const member of instance.getProperties()) {
      const declaration = member.valueDeclaration, name = member.name;
      if (!declaration || ts.getCombinedModifierFlags(declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
      if (declaration.parent !== at && !(name in notes)) continue;
      const type = checker.getTypeOfSymbolAtLocation(member, at);
      const call = type.getCallSignatures()[0];
      let signature = call ? name + checker.signatureToString(call, at, format) : name + ": " + checker.typeToString(type, at, format);
      if (name === "set" && declaration.parent !== at) signature = `set(patch: Partial<NativeProps<typeof ${descriptor.name}>>): this`;
      if (name === "set" && declaration.parent === at) signature = signature.replace(/\bProperties\b/, "NativeProps<typeof " + descriptor.name + ">");
      result.push({ key: name, name, role: call ? "Method" : "Property", signature, source: location(declaration),
        summary: notes[name], terms: [item.name + "." + name] });
    }
    verify(item.name + " methods", result.map(m => m.key), notes);
    const commands = def.getProperty("commands") ? property(def, "commands", at).getProperties() : [];
    verify(item.name + " commands", commands.map(c => c.name), guide.commands);
    if (commands.length) {
      const members = commands.map(c => {
        const kind = checker.getTypeOfSymbolAtLocation(c, at);
        if (!kind.isStringLiteral() || !["void", "integer"].includes(kind.value)) throw Error("Check command " + c.name);
        return {
          key: c.name, name: c.name, role: "Command", summary: guide.commands![c.name],
          signature: `command(name: "${c.name}"${kind.value === "void" ? "" : ", value: number"}): void`,
          source: location(c.declarations![0]), terms: [descriptor.name + "." + c.name, item.name + ".command." + c.name],
        };
      });
      result.push({ key: "command", name: "command", role: "Method", members,
        summary: "Send a one-time operation after mount. Calling it on a detached view throws.",
        signature: "command(...args: NativeCommand<typeof " + descriptor.name + ">): void",
        terms: [item.name + ".command"], source: location(instance.getProperty("command")!.valueDeclaration!) });
    }
    return result;
  }

  function helper(key: string, summary: string): ApiEntry {
    const [name, method] = key.split(".");
    const item = binding(name);
    if (method) {
      const member = checker.getDeclaredTypeOfSymbol(item.symbol).getProperty(method);
      if (!member?.valueDeclaration) throw Error("Unknown method " + key);
      const call = checker.getTypeOfSymbolAtLocation(member, item.declaration).getCallSignatures()[0];
      return { key: name + "-" + method, name: key, summary, role: "Method", source: location(member.valueDeclaration),
        signature: method + checker.signatureToString(call, item.declaration, format) };
    }
    const construct = ts.isClassDeclaration(item.declaration);
    const signature = construct ? constructor(item).display
      : name + checker.signatureToString(value(item).getCallSignatures()[0], item.declaration, format);
    return { key, name, summary, signature, source: item.source, role: construct ? "Class" : "Function",
      imports: [`import { ${name} } from "@foreign-views/appkit";`] };
  }
}
