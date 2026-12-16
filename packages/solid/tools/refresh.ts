import { watchSources } from "@foreign-views/core/watch";
import { resolve } from "node:path";
import { withHotReload } from "@foreign-views/core";
import { batch } from "../src/client";
import { compileSolid, type ModuleCache, type SolidApp } from "../src/compiler";

export function validate(app: SolidApp) {
  if (typeof app.default !== "function" || !app.windowOptions) {
    throw Error("Export a default Solid component and windowOptions");
  }
}

// Minimal ESM hot context. Each build stages its own data until evaluation
// and export validation have succeeded, so bad edits cannot replace proxies.
class HotModule {
  data: Record<string, unknown>;
  invalid = false;
  apply?: (app: SolidApp) => void;

  constructor(previous?: HotModule) { this.data = { ...previous?.data }; }
  accept(callback: (app: SolidApp) => void) { this.apply = callback; }
  decline() { this.invalid = true; }
  invalidate() { this.invalid = true; }
}

type Modules = Map<string, HotModule>;
type Report = (error: unknown) => void;
type Mount = (app: SolidApp, onRenderError: Report) => void;

export function createSolidReload(entry: string, mount: Mount, report?: Report) {
  const path = resolve(entry);
  let active: Modules | undefined;
  let rootName: string | undefined;
  let cache: ModuleCache = new Map();
  let failures: unknown[] | undefined;

  // Renderer boundaries report errors instead of throwing through Solid.
  // Never record a failed owner as the live target for the next patch.
  function onRenderError(error: unknown) {
    if (failures) failures.push(error);
    else report?.(error);
  }
  function apply(update: () => void) {
    failures = [];
    try {
      withHotReload(update);
      if (failures.length) throw failures[0];
    } finally { failures = undefined; }
  }

  async function stage(files: Set<string>, previous?: Modules) {
    const modules: Modules = new Map();
    const nextCache = new Map(cache);
    const { app } = await compileSolid(path, {
      files, cache: nextCache,
      hot(file) {
        if (!modules.has(file)) modules.set(file, new HotModule(previous?.get(file)));
        return modules.get(file);
      },
    });
    validate(app);
    for (const file of nextCache.keys()) {
      if (!files.has(file) && !file.includes("/node_modules/")) nextCache.delete(file);
    }
    return { app, modules, nextCache };
  }

  return async function reload(files = new Set<string>(), activeWatcher = () => true) {
    let { app, modules, nextCache } = await stage(files, active);
    if (!activeWatcher()) return files;
    report?.("");
    // Only reconnect a named, registered root with the same identity. A
    // removed component, opt-out or render failure gets a fresh Solid owner.
    const previous = active;
    active = undefined;
    // An anonymous default can still have registered JSX children. Its own
    // setup code isn't behind a solid-refresh proxy and must run again.
    let remount = !previous || !modules.get(path)?.apply || !app.default.name.startsWith("[solid-refresh]")
      || app.default.name !== rootName
      || [...cache].some(([file, old]) => nextCache.get(file) !== old)
      || [...previous.keys()].some(file => !modules.has(file));
    cache = nextCache;
    if (!remount) {
      apply(() => batch(() => {
        for (const [file, mod] of modules) {
          if (previous?.has(file)) mod.apply?.(app);
          if (mod.invalid) remount = true;
        }
      }));
    }
    if (remount) {
      if (previous?.size) ({ app, modules } = await stage(files));
      if (!activeWatcher()) return files;
      apply(() => mount(app, onRenderError));
    }
    active = modules;
    rootName = app.default.name;
    return files;
  };
}

/** Watch the imported files, including text assets, across atomic editor saves. */
export function watchSolid(entry: string, mount: Mount, report: Report) {
  return watchSources(entry, "solid-refresh", createSolidReload(entry, mount, report), report);
}
