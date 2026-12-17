// This module runs in the toolchain only. Standalone apps contain the client
// runtime, the compiled components and the native bridge, never Babel.
import { transformSync } from "@babel/core";
import { createRequire } from "node:module";
import { dirname, extname, resolve } from "node:path";
import type { Component } from "solid-js";
import type { WindowOptions } from "@foreign-views/core";
import { sourcePlugins } from "@foreign-views/core/source-plugin";
import { readSource } from "@foreign-views/core/watch";

export type SolidApp = { default: Component; windowOptions: WindowOptions };

interface CompilerOptions {
  files?: Set<string>;
  refresh?: boolean;
  standalone?: boolean;
  dependencies?: Set<string>;
}

// The ESM hot API is per file, even though Bun links the application into one
// in-memory module. Replace the generated AST node, leaving user text intact.
function hotModule(filename: string) {
  return {
    visitor: {
      MemberExpression(path: { matchesPattern(name: string): boolean; replaceWithSourceString(source: string): void }) {
        if (path.matchesPattern("import.meta.hot")) {
          path.replaceWithSourceString(`__fvHot(${JSON.stringify(filename)})`);
        }
      },
    },
  };
}

function transform(path: string, source: string, refresh: boolean, standalone: boolean) {
  const plugins: unknown[] = standalone ? [] : sourcePlugins(path);
  if (path.endsWith(".tsx")) {
    plugins.push([require.resolve("@babel/plugin-transform-typescript"), { isTSX: true, onlyRemoveTypeImports: true }]);
  }
  if (refresh) {
    plugins.push([require.resolve("solid-refresh/babel"), { bundler: "esm" }], hotModule(path));
  }
  const result = transformSync(source, {
    filename: path, babelrc: false, configFile: false,
    plugins,
    presets: [[require.resolve("babel-preset-solid"), {
      generate: "universal", moduleName: "@foreign-views/solid", contextToCustomElements: false,
    }]],
  });
  if (result?.code == null) throw Error("Failed to compile " + path);
  return result.code;
}

/** Bun.build plugin for native Solid JSX. All users of the reactive graph,
 * including stores and refresh, must resolve the same client-side Solid. */
export function solidPlugin({ files, refresh = false, standalone = false, dependencies }: CompilerOptions = {}): Bun.BunPlugin {
  return {
    name: "foreign-views-solid",
    setup(builder) {
      const local = (file: string) => resolve(import.meta.dir, file);
      builder.onResolve({ filter: /^@foreign-views\/solid$/ }, () => ({
        path: local("index.ts"), external: !standalone,
      }));
      if (!standalone) {
        // Keep platform components stable across edits and on the host's Solid context.
        builder.onResolve({ filter: /^@foreign-views\/[^/]+\/solid$/ }, ({ path }) => ({
          path, external: true,
        }));
        // Bundling the test adapter here would create a second Native context.
        builder.onResolve({ filter: /^@foreign-views\/solid\/testing$/ }, () => ({
          path: local("testing.ts"), external: true,
        }));
        builder.onResolve({ filter: /^@foreign-views\/core$/ }, () => ({
          path: require.resolve("@foreign-views/core"), external: true,
        }));
      }
      builder.onResolve({ filter: /^(solid-js(\/dist\/(solid|dev)\.js)?|@foreign-views\/solid\/client)$/ }, () => ({
        path: standalone ? require.resolve("solid-js/dist/solid.js") : local("client.ts"),
        external: !standalone,
      }));
      const shared = (path: string) => {
        dependencies?.add(path);
        return { path, external: true };
      };
      // Refresh compares dependencies by reference. Keep unchanged model
      // helpers and store functions stable when editing a JSX template.
      if (dependencies) {
        builder.onResolve({ filter: /^\.\.?\// }, ({ path, importer }) => {
          if (!/\.[jt]sx$/.test(importer) || importer.includes("/node_modules/")) return;
          const file = Bun.resolveSync(path, dirname(importer));
          if (/\.[jt]s$/.test(file)) return shared(file);
        });
      }
      builder.onResolve({ filter: /^(solid-js|@foreign-views\/solid)\/store$/ }, () => {
        if (dependencies) return shared(require.resolve("solid-js/store/dist/dev.js"));
        const production = standalone || process.env.NODE_ENV === "production";
        return { path: require.resolve(production ? "solid-js/store/dist/store.js" : "solid-js/store/dist/dev.js") };
      });
      builder.onLoad({ filter: /\.(metal|html|txt|json)$/ }, async ({ path }) => {
        if (path.includes("/node_modules/")) return;
        return { loader: extname(path) === ".json" ? "json" : "text", contents: await readSource(files, path) };
      });
      builder.onLoad({ filter: /\.[jt]sx?$/ }, async ({ path }) => {
        if (path.includes("/node_modules/")) return;
        if (!path.endsWith("x") && !files) return;
        const source = await readSource(files, path);
        if (!path.endsWith("x")) return { loader: path.endsWith(".ts") ? "ts" : "js", contents: source };
        return { loader: "js", contents: transform(path, source, refresh, standalone) };
      });
    },
  };
}

async function build(config: Bun.BuildConfig) {
  const result = await Bun.build({
    loader: { ".html": "text", ".metal": "text", ".txt": "text" },
    throw: false, ...config,
  });
  if (!result.success) throw Error(result.logs.map(log => log.message).join("\n"));
  return result;
}

export type ModuleCache = Map<string, { code: string; exports: unknown }>;

/** Compile and evaluate an App.tsx (or another module) without opening a window.
 * Pass the module shape as a generic to access additional exports in tests. */
export async function compileSolid<T = SolidApp>(entry: string, options: {
  hot?: (path: string) => unknown; files?: Set<string>; cache?: ModuleCache;
} = {}): Promise<{ app: T; files: Set<string> }> {
  const path = resolve(entry);
  const { hot, files = new Set<string>(), cache } = options;
  // An inherited production environment has no Solid dev hooks. In that
  // case the watcher can still reload by mounting a fresh component.
  const refresh = !!hot && process.env.NODE_ENV !== "production";
  const dependencies = refresh ? new Set<string>() : undefined;
  const { outputs: [bundle] } = await build({
    entrypoints: [path], target: "node", format: "cjs",
    plugins: [solidPlugin({ files, refresh, dependencies })],
  });
  const code = await bundle.text();
  const cached = cache?.get(path);
  if (!hot && cached?.code === code) return { app: cached.exports as T, files };
  const imports = new Map<string, unknown>();
  for (const file of dependencies ?? []) {
    const dependency = await compileSolid(file, { files, cache });
    imports.set(file, dependency.app);
  }
  const module = { exports: {} as T };
  const load = new Function("module", "exports", "require", "__fvHot", code);
  const nativeRequire = createRequire(path);
  const get = (id: string) => imports.has(id) ? imports.get(id) : nativeRequire(id);
  load(module, module.exports, imports.size ? get : nativeRequire, hot);
  if (!hot) cache?.set(path, { code, exports: module.exports });
  return { app: module.exports, files };
}

/** Compile a main.ts entry that calls runApp into a self-contained Bun executable. */
export async function buildSolid(entry: string, outfile: string) {
  const result = await build({
    metafile: true,
    entrypoints: [resolve(entry)], target: "bun", compile: { outfile: resolve(outfile) },
    minify: true, define: { "process.env.NODE_ENV": JSON.stringify("production") },
    plugins: [solidPlugin({ standalone: true })],
  });
  return result.metafile;
}
