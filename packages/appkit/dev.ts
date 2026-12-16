import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createViewRoot, openRuntime, View, withHotReload, type WindowOptions } from "@foreign-views/core";
import { readSource, watchSources } from "@foreign-views/core/watch";
import { stageOwner } from "./session";

type App = { windowOptions: WindowOptions; default: () => View };

// Compile app-local sources and assets. The runtime and all SDK packages,
// including the session and the native window, must stay outside this bundle.
async function compile(entry: string, files: Set<string>) {
  const result = await Bun.build({
    entrypoints: [entry], target: "node", format: "cjs", external: ["@foreign-views/*"],
    loader: { ".metal": "text", ".html": "text" },
    plugins: [{
      name: "foreign-views-appkit-refresh",
      setup(builder) {
        builder.onLoad({ filter: /\.(?:[jt]s|metal|html|txt|json)$/ }, async ({ path }) => {
          if (path.includes("/node_modules/")) return;
          const loader = path.endsWith(".json") ? "json" : /\.[jt]s$/.test(path) ? "ts" : "text";
          return { loader, contents: await readSource(files, path) };
        });
      },
    }],
  });
  if (!result.success) throw Error(result.logs.map(log => log.message).join("\n"));
  const mod = { exports: {} as App };
  const evaluate = new Function("module", "exports", "require", await result.outputs[0].text());
  evaluate(mod, mod.exports, createRequire(entry));
  const app = mod.exports;
  if (typeof app.default !== "function" || !app.windowOptions) throw Error("Export a default view builder and windowOptions");
  return app;
}

export function createAppKitReload(entry: string, mount: (view: View, options: WindowOptions) => void) {
  const path = resolve(entry);
  let dispose: (() => void) | undefined;
  let stopped = false;
  return {
    async reload(files = new Set<string>(), active = () => true) {
      const app = await compile(path, files);
      if (stopped || !active()) return;
      const next = withHotReload(() => stageOwner(() => {
        const view = app.default();
        if (!(view instanceof View)) throw Error("Expected an AppKit, SwiftUI or Metal view");
        mount(view, app.windowOptions);
      }));
      const old = dispose;
      dispose = next;
      old?.();
    },
    stop() { stopped = true; dispose?.(); dispose = undefined; },
  };
}

/** Keep one NSWindow and scheduler. Each successful edit replaces its contents. */
export function devAppKit(entry: string) {
  let app: ReturnType<typeof openRuntime<View>> | undefined;
  const target = createAppKitReload(entry, (view, options) => {
    app ??= openRuntime<View>({ ...options, host: options.host ?? "appkit" }, (submit, report) => {
      const root = createViewRoot(submit, report);
      return { ...root, unmount() { stop(); root.unmount(); } };
    }, "typescript");
    app.render(view);
    app.report("");
  });
  const unwatch = watchSources(entry, "appkit-refresh", target.reload, error => {
    if (app) app.report(error);
    else console.error(error);
  });
  function stop() { unwatch(); target.stop(); }
  return stop;
}
