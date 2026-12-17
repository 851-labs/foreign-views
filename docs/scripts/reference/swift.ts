import { swiftExamples } from "../../reference/swift/examples";
import { swiftNotes } from "../../reference/swift/notes";
import { memberId, pageId, type ApiEntry, type ApiPage, type Link } from "../../src/reference/model";
import { exampleLink, guideLink } from "./related";
import { checkedSwiftSnapshot, type SwiftSnapshot, type SwiftSymbol } from "./swift-graph";

const kinds: Record<string, string> = {
  protocol: "Protocol", class: "Class", struct: "Structure", enum: "Enumeration",
  "enum.case": "Case", associatedtype: "Associated type", init: "Initializer",
  property: "Property", "type.property": "Type property", method: "Method", "type.method": "Type method",
};

function kebab(name: string) {
  return name.replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
}

// The standard-library validation extensions belong next to the protocol
// they implement. Keep their full Swift spellings in search and anchors.
const owner = (s: SwiftSymbol) => s.extension === "Swift" ? "NativeFieldValue" : s.name.split(".")[0];
const pathFor = (s: SwiftSymbol) => "api/swift/" + kebab(s.module) + "/" + kebab(owner(s));

function identify(s: SwiftSymbol) {
  const type = owner(s);
  const name = s.name.startsWith(type + ".") ? s.name.slice(type.length + 1) : s.name;
  const variant = s.defaultFor ? "default" : s.name === "NativeServiceOperation.init(_:)"
    ? (s.signature.startsWith("init<") ? "value" : "void") : "";
  const note = variant ? name + " " + variant : name;
  const key = name === type ? "declaration" : kebab(note);
  return { name, variant, note, key, id: memberId(pageId(pathFor(s)), key) };
}

function role(s: SwiftSymbol, variant: string) {
  if (!kinds[s.kind]) throw Error("Unclassified Swift declaration " + s.name + " (" + s.kind + ")");
  if (s.defaultFor) return "Default implementation";
  if (s.requirement) return s.kind === "associatedtype" ? "Associated type" : "Requirement";
  if (s.extension === "Swift") return "Swift extension";
  if (variant) return variant === "value" ? "Value initializer" : "Void initializer";
  return kinds[s.kind];
}

function terms(s: SwiftSymbol, variant: string) {
  const short = s.name.split("(")[0];
  const suffix = variant === "default" ? " default" : "";
  const namespace = s.extension ?? s.module;
  return [...new Set([short, s.name, namespace + "." + short, namespace + "." + s.name]
    .map(name => name + suffix))];
}

function swiftGuides(type: SwiftSymbol): Link[] {
  if (type.module === "ForeignViewsEmbedded") {
    const links = [guideLink("embedded"), exampleLink("swatchbook")];
    if (type.name === "OffscreenHost") links.push(guideLink("testing"));
    if (type.name === "ForeignViewError") links.push(guideLink("troubleshooting"));
    return links;
  }
  const modules = (section?: string) => guideLink("native-modules", section);
  switch (type.name) {
    case "NativeModuleError":
      return [guideLink("troubleshooting"), modules()];
    case "NativeControllerComponent":
      return [guideLink("hybrid"), modules("module-controller"), exampleLink("folio")];
    case "NativeChildren": case "NativeSwiftComponent":
      return [guideLink("hybrid"), modules("module-swift")];
    case "NativeCommandComponent": case "NoNativeCommand":
      return [guideLink("extensions"), modules("module-commands")];
    case "NativeComponent": case "NativeObject":
      return [guideLink("extensions"), modules("module-appkit")];
    case "NativeBindingUpdate": case "NativeContext": case "NativeValueAdapter": case "NativeValues":
      return [guideLink("extensions"), modules()];
    case "NativeService": case "NativeServiceOperation": case "NativeServiceFailure":
      return [modules("module-services")];
    case "AppKitColorRGBA8": case "SwiftUIColorRGBA8": case "UnixMilliseconds":
      return [modules("module-pickers")];
    case "NativeRegistrar":
      return [modules("module-build")];
    default:
      return [modules()];
  }
}

const sections = [
  ["type", "Declaration"], ["requirements", "Protocol requirements"],
  ["defaults", "Default implementations"], ["members", "Members"],
  ["extensions", "Swift standard library extensions"],
] as const;

function section(s: SwiftSymbol) {
  if (s.name === owner(s)) return "type";
  if (s.requirement) return "requirements";
  if (s.defaultFor) return "defaults";
  if (s.extension === "Swift") return "extensions";
  return "members";
}

export async function swiftPages(): Promise<ApiPage[]> {
  return swiftReference(checkedSwiftSnapshot());
}

export function swiftReference({ symbols, macOS }: SwiftSnapshot): ApiPage[] {
  const roots = symbols.filter(s => !s.name.includes("."));
  const types = new Map(roots.map(s => [s.name, s]));
  if (types.size !== roots.length) throw Error("Ambiguous Swift type name across products");
  const byID = new Map(symbols.map(s => [s.id, s]));
  if (byID.size !== symbols.length) throw Error("Duplicate Swift symbol identifier");
  const anchors = new Set<string>();
  const pages: ApiPage[] = [];
  for (const name of [...Object.keys(swiftNotes), ...Object.keys(swiftExamples), ...symbols.map(owner)]) {
    if (!types.has(name)) throw Error("Unknown Swift type " + name);
  }

  for (const type of types.values()) {
    const notes = swiftNotes[type.name];
    const example = swiftExamples[type.name];
    if (!notes || !example) throw Error("Missing Swift notes or example for " + pageId(pathFor(type)));
    const pending = new Set(Object.keys(notes.members));
    const related: Link[] = notes.related.map(title => {
      const target = types.get(title);
      if (!target) throw Error("Unknown related Swift type " + title);
      return { title, id: pageId(pathFor(target)) };
    });

    const entries = new Map<string, ApiEntry[]>();
    const declarations = symbols.filter(s => owner(s) === type.name).sort((a, b) => {
      const [fileA, lineA] = a.source.split("#L"), [fileB, lineB] = b.source.split("#L");
      return fileA === fileB ? Number(lineA) - Number(lineB) : fileA < fileB ? -1 : 1;
    });
    for (const s of declarations) {
      const { id, key, name, variant, note } = identify(s);
      if (anchors.has(id)) throw Error("Duplicate Swift link " + id);
      anchors.add(id);
      const summary = s === type ? notes.declaration : notes.members[note];
      if (!summary?.trim()) throw Error("Missing Swift description for " + type.name + "." + note + " (" + id + ")");
      pending.delete(note);

      const links: Link[] = [];
      if (s.defaultFor) {
        const requirement = byID.get(s.defaultFor);
        if (!requirement?.requirement) throw Error("Missing protocol requirement for " + s.name);
        links.push({ title: requirement.name, id: identify(requirement).id });
      }
      if (s.requirement) {
        for (const impl of symbols.filter(other => other.defaultFor === s.id)) {
          links.push({ title: owner(impl) + " default", id: identify(impl).id });
        }
      }
      const details: string[] = [];
      if (s.constraints) details.push("Applies when " + s.constraints.map(c => "`" + c + "`").join(" and ") + ".");
      if (s.availability) details.push(...s.availability);

      const bucket = section(s);
      if (!entries.has(bucket)) entries.set(bucket, []);
      entries.get(bucket)!.push({
        key, name, role: role(s, variant), signature: s.signature, source: s.source,
        summary, terms: terms(s, variant),
        ...(details.length > 0 && { details }), ...(links.length > 0 && { links }),
      });
    }
    if (pending.size) throw Error("Unknown Swift member on " + type.name + " · " + [...pending].join(", "));
    const context = [type.module, "macOS " + macOS + "+"];
    if (type.name === "EmbeddedDebug") context.push("Debug only");
    if (type.signature.includes("@MainActor")) context.push("Main actor");
    pages.push({
      group: "Swift", path: pathFor(type), title: type.name, source: type.source, context,
      summary: notes.summary, imports: ["import " + type.module],
      terms: [type.module + "." + type.name, ...notes.terms],
      examples: [example], links: [...swiftGuides(type), ...related, notes.consumer],
      sections: sections.flatMap(([key, title]) => entries.has(key) ? [{ key, title, entries: entries.get(key)! }] : []),
    });
  }
  return pages.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

if (import.meta.main) {
  const [command, ...extra] = process.argv.slice(2);
  if (extra.length || (command !== "--check" && command !== "--write")) {
    throw Error("Usage: bun docs/scripts/reference/swift.ts --check | --write");
  }
  const { extractSwift } = await import("./swift-extract");
  await extractSwift(command, swiftPages);
}
