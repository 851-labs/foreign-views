// Loaded by the dev runner only. The native bridge and the React runtime
// live outside this bundle. Changes re-evaluate just the application's modules.
import * as Refresh from "react-refresh/runtime";
import refreshPlugin from "react-refresh/babel";
import { transformSync } from "@babel/core";
import { dirname, relative, resolve } from "node:path";
import { createRequire } from "node:module";
import { watch } from "node:fs";
import type { ComponentType } from "react";
import { withHotReload, type WindowOptions } from "@glasswave/core";

Refresh.injectIntoGlobalHook(globalThis);

export type DemoModule = { default: ComponentType; windowOptions: WindowOptions };
export async function compile(entry: string) {
  const base = dirname(resolve(entry));
  const files = new Set<string>();
  const result = await Bun.build({
    entrypoints: [resolve(entry)],
    target: "node", format: "cjs",
    external: ["react", "react/*", "glasswave", "@glasswave/react", "@glasswave/core", "@glasswave/core/*", "scheduler"],
    loader: { ".metal": "text", ".html": "text" },
    plugins: [{
      name: "glasswave-fast-refresh",
      setup(builder) {
        builder.onLoad({ filter: /\.(metal|html|txt)$/ }, async ({path}) => {
          files.add(path);
          return { loader:"text", contents:await Bun.file(path).text() };
        });
        builder.onLoad({ filter: /\.[jt]sx?$/ }, async ({ path }) => {
          if (path.includes("/node_modules/")) return;
          files.add(path);
          const transformed = transformSync(await Bun.file(path).text(), {
            filename: path, babelrc: false, configFile: false,
            parserOpts: { plugins: ["typescript", "jsx"] },
            plugins: [[refreshPlugin, { skipEnvCheck: true }]],
          });
          if (!transformed?.code) throw Error("Failed to transform " + path);
          const prefix = JSON.stringify(relative(base, path) + "#");
          return { loader: "tsx", contents: `
            const $RefreshSig$ = __gwSig;
            const $RefreshReg$ = (type, id) => __gwReg(type, ${prefix} + id);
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
  const load = new Function("module", "exports", "require", "__gwReg", "__gwSig", code);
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
  let busy = false, pending = false;
  let timer: ReturnType<typeof setTimeout>;
  const folders = new Map<string, ReturnType<typeof watch>>();
  function observe(dir: string) {
    if (folders.has(dir)) return;
    folders.set(dir, watch(dir, { recursive: true }, (_, path) => {
      if (!path || !/\.(?:[jt]sx?|html|metal|json|txt)$/.test(path)) return;
      if (path.split("/").some(part => [".git",".build","node_modules"].includes(part))) return;
      clearTimeout(timer);
      timer = setTimeout(reload, 75);
    }));
  }
  async function reload() {
    if (busy) { pending = true; return; }
    busy = true;
    const start = performance.now();
    try {
      const next = await compile(entry);
      for (const file of next.files) observe(dirname(file));
      report("");
      withHotReload(() => {
        next.apply();
        apply(next.app);
      });
      console.log(`[refresh] ${relative(process.cwd(), entry)} · ${Math.round(performance.now()-start)} ms · pid ${process.pid}`);
    } catch (error) {
      report(error);
    } finally {
      busy = false;
      if (pending) { pending = false; void reload(); }
    }
  }
  observe(dirname(resolve(entry)));
  void reload();
  return () => { clearTimeout(timer); for (const watcher of folders.values()) watcher.close(); };
}
