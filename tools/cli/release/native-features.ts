import type { Kind } from "../../../packages/core/src/schema";

// The root renderer already implements ZStack. Raw extension slots use the
// shared registry. The eight window declarations form one controller.
export const optionalKinds = [
  "vstack", "hstack", "spacer", "text", "symbol", "button", "field", "toggle", "slider",
  "mesh", "web", "metal", "scroll", "action", "divider", "gradient", "list", "image", "menu",
] as const satisfies readonly Kind[];

const controls = [
  "stack", "split", "spacer", "divider", "label", "symbol", "button", "segments", "open", "search", "editor",
] as const;

export type NativeOmission =
  | `FV_OMIT_${Uppercase<typeof optionalKinds[number]>}`
  | `FV_OMIT_APPKIT_${Uppercase<typeof controls[number]>}`
  | "FV_OMIT_NAVIGATION" | "FV_OMIT_APPKIT_TABLE" | "FV_OMIT_APPKIT_PAGED_TABLE" | "FV_OMIT_SUMMARY_LIST";

export const features = new Map<NativeOmission, string>([
  ["FV_OMIT_NAVIGATION", "core/src/tags/navigation.ts"],
  ["FV_OMIT_APPKIT_TABLE", "appkit/src/tags/table.ts"],
  ["FV_OMIT_APPKIT_PAGED_TABLE", "appkit/src/tags/paged-table.ts"],
  ["FV_OMIT_SUMMARY_LIST", "appkit/src/tags/summary-list.ts"],
]);
for (const kind of optionalKinds) {
  features.set(`FV_OMIT_${kind.toUpperCase()}` as NativeOmission, `core/src/tags/${kind}.ts`);
}
for (const control of controls) {
  features.set(`FV_OMIT_APPKIT_${control.toUpperCase()}` as NativeOmission, `appkit/src/tags/${control}.ts`);
}

function sdkPath(path: string) {
  return /(?:^|\/)(?:packages|@foreign-views)\/((?:core|appkit)\/src\/.+)$/.exec(path.replaceAll("\\", "/"))?.[1];
}

/** Only decide from the production bundle, including lazy imports and
 * re-exports. An SDK input with zero bytes was considered, then removed.
 * Unknown layouts, prebundled SDKs and partial reports keep the full host. */
export function nativeOmissions(graph?: Bun.BuildMetafile): NativeOmission[] {
  if (!graph?.inputs || !graph.outputs) return [];
  const sources = new Set(Object.keys(graph.inputs).map(sdkPath));
  if (!sources.has("core/src/tags/index.ts")) return [];
  const retained = new Set<string>();
  const reported = new Set<string>();
  for (const output of Object.values(graph.outputs)) {
    if (!output?.inputs) return [];
    for (const [path, contribution] of Object.entries(output.inputs)) {
      if (!Number.isSafeInteger(contribution?.bytesInOutput) || contribution.bytesInOutput < 0) return [];
      const source = sdkPath(path);
      if (!source) continue;
      if (!sources.has(source)) return [];
      reported.add(source);
      if (contribution.bytesInOutput > 0) retained.add(source);
    }
  }
  if (!retained.has("core/src/tree.ts")) return [];
  const omitted: NativeOmission[] = [];
  for (const [flag, path] of features) {
    // A partial output map could have dropped a live feature. Only an explicit
    // zero across all chunks or a missing import proves that it is unused.
    const barrel = path.startsWith("core/") ? "core/src/tags/index.ts" : "appkit/src/index.ts";
    if ((sources.has(path) || sources.has(barrel)) && !reported.has(path)) return [];
    if (!retained.has(path)) omitted.push(flag);
  }
  return omitted;
}
