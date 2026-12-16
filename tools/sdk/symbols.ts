// Read only the public signature fragments. Never copy Apple documentation
// or treat Swift expressions (including defaults) as source code.
type Availability = {
  domain: string;
  introduced?: { major: number; minor?: number; patch?: number };
  isUnconditionallyDeprecated?: boolean;
  isUnconditionallyUnavailable?: boolean;
  deprecated?: { major: number };
  obsoleted?: { major: number };
};
type Fragment = { kind: string; spelling: string };
type Parameter = { name: string; internalName?: string; declarationFragments: Fragment[] };
export type Symbol = {
  identifier: { precise: string };
  kind: { identifier: string };
  pathComponents: string[];
  accessLevel?: string;
  availability?: Availability[];
  functionSignature?: { parameters?: Parameter[] };
  swiftGenerics?: { constraints?: { lhs: string; rhs: string; kind: string }[] };
  declarationFragments?: Fragment[];
};
export type Graph = {
  symbols: Symbol[];
  relationships: { kind: string; source: string; target: string; targetFallback?: string }[];
};

export function availability(view: Symbol, initializer: Symbol) {
  let version = 2600;
  for (const item of [...view.availability ?? [], ...initializer.availability ?? []]) {
    if (item.domain !== "macOS" && item.domain !== "*") continue;
    if (item.isUnconditionallyDeprecated || item.isUnconditionallyUnavailable ||
        (item.deprecated && item.deprecated.major < 10_000) || item.obsoleted)
      throw Error("Deprecated or unavailable");
    if (item.introduced) {
      const { major, minor = 0, patch } = item.introduced;
      if (patch && major >= 26) throw Error("Patch-level availability");
      version = Math.max(version, major * 100 + minor);
    }
  }
  if (version > 2600) return Math.floor(version / 100) + "." + version % 100;
}
