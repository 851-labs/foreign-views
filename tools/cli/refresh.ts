// Loaded by the dev runner only. The native bridge and the React runtime
// live outside this bundle. Changes re-evaluate just the application's modules.
import * as Refresh from "react-refresh/runtime";
import refreshPlugin from "react-refresh/babel";
import { transformSync } from "@babel/core";
import { dirname, relative, resolve } from "node:path";
import { createRequire } from "node:module";
import { readSource, watchSources } from "@foreign-views/core/watch";
import { sourcePlugins } from "@foreign-views/core/source-plugin";
import type { ComponentType } from "react";
import { withHotReload, type WindowOptions } from "@foreign-views/core";

Refresh.injectIntoGlobalHook(globalThis);

export type DemoModule = { default: ComponentType; windowOptions: WindowOptions };
export async function compile(entry: string, files = new Set<string>()) {
  const base = dirname(resolve(entry));
  const result = await Bun.build({
    entrypoints: [resolve(entry)],
    target: "node", format: "cjs",
    external: ["react", "react/*", "@foreign-views/react", "@foreign-views/core", "@foreign-views/core/*", "scheduler"],
    loader: { ".metal": "text", ".html": "text" },
    plugins: [{
      name: "foreign-views-fast-refresh",
      setup(builder) {
        // Preserve toolkit component identity across edits.
        builder.onResolve({ filter: /^@foreign-views\/[^/]+\/react$/ }, ({ path }) => ({ path, external: true }));
        builder.onLoad({ filter: /\.(metal|html|txt|json)$/ }, async ({path}) => {
          if (path.includes("/node_modules/")) return;
          return { loader: path.endsWith(".json") ? "json" : "text", contents: await readSource(files, path) };
        });
        builder.onLoad({ filter: /\.[jt]sx?$/ }, async ({ path }) => {
          if (path.includes("/node_modules/")) return;
          const transformed = transformSync(await readSource(files, path), {
            filename: path, babelrc: false, configFile: false,
            parserOpts: { plugins: ["typescript", "jsx"] },
            plugins: [...sourcePlugins(path), [refreshPlugin, { skipEnvCheck: true }]],
          });
          if (!transformed?.code) throw Error("Failed to transform " + path);
          const prefix = JSON.stringify(relative(base, path) + "#");
          return { loader: "tsx", contents: `
            const $RefreshSig$ = __fvSig;
            const $RefreshReg$ = (type, id) => __fvReg(type, ${prefix} + id);
            ${transformed.code}
          ` };
        });
      },
    }],
  });
  if (!result.success) throw Error(result.logs.map(x => x.message).join("\n"));
  // Register only after the new module has evaluated successfully. A failed
  // edit must leave the previous component families and handlers intact.
  const registrations: [unknown, string][] = [];
  const module = { exports: {} as DemoModule };
  const code = await result.outputs[0].text();
  const load = new Function("module", "exports", "require", "__fvReg", "__fvSig", code);
  load(module, module.exports, createRequire(resolve(entry)),
    (type: unknown, id: string) => registrations.push([type, id]), Refresh.createSignatureFunctionForTransform);
  if (!module.exports.default || !module.exports.windowOptions) throw Error("Export a default component and windowOptions");
  return {
    app: module.exports, files,
    apply() {
      for (const [type, id] of registrations) Refresh.register(type, id);
      Refresh.register(module.exports.default, "#root");
      return Refresh.performReactRefresh();
    },
  };
}

export function watchApp(entry: string, apply: (mod: DemoModule) => void, report: (err: unknown) => void) {
  return watchSources(entry, "refresh", async (files, active) => {
    const next = await compile(entry, files);
    if (!active()) return;
    report("");
    withHotReload(() => {
      next.apply();
      apply(next.app);
    });
  }, report);
}
