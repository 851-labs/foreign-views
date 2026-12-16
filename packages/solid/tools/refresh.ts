import { watch, type FSWatcher } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { withHotReload } from "@glasswave/core";
import { batch } from "../client";
import { compileSolid, type ModuleCache, type SolidApp } from "../compiler";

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

  return async function reload(files = new Set<string>()) {
    let { app, modules, nextCache } = await stage(files, active);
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
      apply(() => mount(app, onRenderError));
    }
    active = modules;
    rootName = app.default.name;
    return files;
  };
}

/** Watch the imported files, including text assets, across atomic editor saves. */
export function watchSolid(entry: string, mount: Mount, report: Report) {
  const path = resolve(entry);
  const folders = new Map<string, FSWatcher>();
  let files = new Set([path]);
  let timer: ReturnType<typeof setTimeout>;
  let busy = false, pending = false, stopped = false, failed = false;
  const reload = createSolidReload(path,
    (app, onError) => { if (!stopped) mount(app, onError); },
    error => { if (!stopped) report(error); });

  function observe(dir: string) {
    if (folders.has(dir)) return;
    folders.set(dir, watch(dir, { recursive: true }, (_, name) => {
      if (!name || !/\.(?:[jt]sx?|html|metal|json|txt)$/.test(name)) return;
      if (!failed && !files.has(resolve(dir, name))) return;
      clearTimeout(timer);
      timer = setTimeout(update, 75);
    }));
  }

  async function update() {
    if (stopped) return;
    if (busy) { pending = true; return; }
    busy = true;
    const start = performance.now();
    const changed = new Set([path]);
    try {
      await reload(changed);
      if (stopped) return;
      files = changed;
      failed = false;
      console.log(`[solid-refresh] ${relative(process.cwd(), path)} · ${Math.round(performance.now()-start)} ms · pid ${process.pid}`);
    } catch (error) {
      failed = true;
      if (!stopped) report(error);
    } finally {
      if (!stopped) {
        const needed = new Set([...changed].map(file => dirname(file)));
        for (const dir of needed) observe(dir);
        if (!failed) for (const [dir, watcher] of folders) {
          if (!needed.has(dir)) { watcher.close(); folders.delete(dir); }
        }
      }
      busy = false;
      if (pending) { pending = false; void update(); }
    }
  }
  observe(dirname(path));
  void update();
  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const watcher of folders.values()) watcher.close();
  };
}
