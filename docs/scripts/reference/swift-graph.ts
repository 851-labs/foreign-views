import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { nativeSources } from "../../../packages/core/src/native-paths";

export const repo = resolve(import.meta.dir, "../../..");
export const snapshotPath = join(repo, "docs/reference/swift/symbols.json");
export const products = ["ForeignViewsEmbedded", "ForeignViewsModules"] as const;
export type SwiftProduct = typeof products[number];

export type SwiftSymbol = {
  id: string;
  module: SwiftProduct;
  name: string;
  kind: string;
  signature: string;
  source: string;
  requirement?: boolean;
  defaultFor?: string;
  extension?: string;
  constraints?: string[];
  availability?: string[];
};

export type SwiftSnapshot = {
  format: 1;
  compiler: string;
  macOS: string;
  sourceHash: string;
  symbols: SwiftSymbol[];
};

const portable = (path: string) => path.split(sep).join("/");

// Hash the manifest and the entire public targets, including files added since
// the last extraction. Reading only files named in the snapshot misses new APIs.
export function swiftSourceHash(root = repo) {
  const inputs = ["Package.swift"];
  for (const product of products) {
    const folder = join(root, nativeSources, product);
    for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (file.isFile() && file.name.endsWith(".swift")) {
        inputs.push(portable(relative(root, join(file.parentPath, file.name))));
      }
    }
  }
  const hash = createHash("sha256");
  for (const path of inputs.sort()) {
    hash.update(path).update("\0").update(readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n")).update("\0");
  }
  return hash.digest("hex");
}

export function checkedSwiftSnapshot(root = repo): SwiftSnapshot {
  const snapshot: SwiftSnapshot = JSON.parse(readFileSync(join(root, "docs/reference/swift/symbols.json"), "utf8"));
  if (snapshot.format !== 1 || snapshot.sourceHash !== swiftSourceHash(root)) {
    throw Error("Swift reference is stale. On macOS run bun docs/scripts/reference/swift.ts --write from the checkout.");
  }
  return snapshot;
}

type Version = { major: number; minor?: number; patch?: number };
type Availability = {
  domain: string;
  introduced?: Version;
  deprecated?: Version;
  obsoleted?: Version;
  isUnconditionallyDeprecated?: boolean;
  isUnconditionallyUnavailable?: boolean;
  renamed?: string;
  message?: string;
};
type RawSymbol = {
  kind: { identifier: string };
  identifier: { precise: string };
  accessLevel: string;
  location?: { uri: string; position: { line: number } };
  pathComponents: string[];
  declarationFragments: { spelling: string }[];
  swiftExtension?: {
    extendedModule: string;
    constraints?: { kind: string; lhs: string; rhs: string }[];
  };
  availability?: Availability[];
};
type RawGraph = {
  metadata: { generator: string };
  module: { name: SwiftProduct; platform: { operatingSystem: { minimumVersion: Version } } };
  symbols: RawSymbol[];
  relationships: { kind: string; source: string; target: string }[];
};

const version = (v: Version) => [v.major, v.minor, v.patch].filter(n => n !== undefined).join(".");

function availability(a: Availability) {
  return [
    a.domain, a.introduced && version(a.introduced) + "+",
    a.deprecated && "deprecated in " + version(a.deprecated),
    a.obsoleted && "removed in " + version(a.obsoleted),
    a.isUnconditionallyDeprecated && "deprecated", a.isUnconditionallyUnavailable && "unavailable",
    a.renamed && "renamed to " + a.renamed, a.message,
  ].filter(Boolean).join(" ");
}

function declaration(symbol: RawSymbol, line: string) {
  let signature = symbol.declarationFragments.map(f => f.spelling).join("").replaceAll(" : ", ": ");
  // Swift's fragments omit explicit conformances on concrete types. Restore
  // these from the declaration, excluding inferred marker protocols.
  const inherits = line.match(/\b(?:class|struct|enum)\s+\w+(?:<.*>)?\s*:\s*([^{]+)/)?.[1]?.trim();
  if (inherits && /^swift\.(class|struct|enum)$/.test(symbol.kind.identifier)) {
    signature = signature.replace(/ where |$/, match => ": " + inherits + match);
  }
  return signature;
}

// Read every extension graph too, e.g. ForeignViewsModules@Swift. The precise
// identifier distinguishes overloads, requirements and their implementations.
export function normalizeSwiftGraphs(directory: string, root = repo): SwiftSnapshot {
  const records = new Map<string, SwiftSymbol>();
  const files = new Map<string, string[]>();
  const graphs = readdirSync(directory).filter(file => file.endsWith(".symbols.json")).sort();
  const compiler = new Set<string>(), platforms = new Set<string>();
  for (const product of products) {
    if (!graphs.includes(product + ".symbols.json")) throw Error("Missing Swift graph for " + product);
  }
  for (const file of graphs) {
    const graph: RawGraph = JSON.parse(readFileSync(join(directory, file), "utf8"));
    const module = graph.module.name;
    if (!products.includes(module)) continue;
    compiler.add(graph.metadata.generator);
    platforms.add(version(graph.module.platform.operatingSystem.minimumVersion));
    const defaults = new Map<string, string>(), requirements = new Set<string>();
    for (const link of graph.relationships) {
      if (link.kind === "defaultImplementationOf") defaults.set(link.source, link.target);
      if (link.kind === "requirementOf") requirements.add(link.source);
    }
    for (const symbol of graph.symbols) {
      const id = symbol.identifier.precise;
      if (!symbol.location || id.includes("::SYNTHESIZED::") || !["public", "open"].includes(symbol.accessLevel)) continue;
      const path = portable(relative(root, fileURLToPath(symbol.location.uri)));
      if (!path.startsWith(nativeSources + "/" + module + "/")) continue;
      if (!files.has(path)) files.set(path, readFileSync(join(root, path), "utf8").split(/\r?\n/));
      const row = symbol.location.position.line;
      const line = files.get(path)![row];
      if (!line) throw Error("Missing declaration for " + id + " in " + path);
      const record: SwiftSymbol = {
        id, module, name: symbol.pathComponents.join("."),
        kind: symbol.kind.identifier.replace(/^swift\./, ""),
        signature: declaration(symbol, line), source: path + "#L" + (row + 1),
      };
      if (requirements.has(id)) record.requirement = true;
      if (defaults.has(id)) record.defaultFor = defaults.get(id);
      const ext = symbol.swiftExtension;
      if (ext) record.extension = ext.extendedModule;
      if (ext?.constraints?.length) record.constraints = ext.constraints.map(c =>
        c.lhs + (c.kind === "sameType" ? " == " : c.kind === "superclass" || c.kind === "conformance" ? ": " : " " + c.kind + " ") + c.rhs).sort();
      if (symbol.availability?.length) record.availability = symbol.availability.map(availability).sort();
      if (records.has(id) && JSON.stringify(records.get(id)) !== JSON.stringify(record)) {
        throw Error("Conflicting declarations for " + record.name);
      }
      records.set(id, record);
    }
  }
  if (compiler.size !== 1 || platforms.size !== 1) throw Error("Swift graphs must share a compiler and deployment target");
  const symbols = [...records.keys()].sort().map(id => records.get(id)!);
  return { format: 1, compiler: [...compiler][0], macOS: [...platforms][0], sourceHash: swiftSourceHash(root), symbols };
}
