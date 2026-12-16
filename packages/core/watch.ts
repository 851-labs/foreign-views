import { watch, type FSWatcher } from "node:fs";
import { dirname, relative, resolve } from "node:path";

// Both compilers add source files to the set before transforming them. On
// failure, keep the previous graph alive and watch the failed import as well.
// Watch directories so editors can replace files with atomic renames.
export function watchSources(
  entry: string,
  tag: string,
  reload: (files: Set<string>, active: () => boolean) => Promise<unknown>,
  report: (error: unknown) => void,
) {
  const path = resolve(entry);
  const folders = new Map<string, FSWatcher>();
  let files = new Set([path]);
  let compiling: Set<string> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false, stopped = false, failed = false;
  const active = () => !stopped;

  function observe(dir: string) {
    if (folders.has(dir)) return;
    const watcher = watch(dir, { recursive: true }, (_, name) => {
      if (stopped || !name) return;
      const file = resolve(dir, name);
      if (!files.has(file) && !compiling?.has(file)) {
        // A newly created file may resolve a previously missing import.
        if (!failed || !/\.(?:[jt]sx?|html|metal|json|txt)$/.test(name)) return;
        if (name.split("/").some(part => [".git", ".build", "node_modules"].includes(part))) return;
      }
      clearTimeout(timer);
      timer = setTimeout(update, 75);
    });
    watcher.on("error", error => {
      watcher.close();
      folders.delete(dir);
      if (!stopped) report(error);
    });
    folders.set(dir, watcher);
  }

  async function update() {
    if (stopped) return;
    if (compiling) { pending = true; return; }
    const start = performance.now();
    compiling = new Set([path]);
    try {
      await reload(compiling, active);
      if (stopped) return;
      files = compiling;
      failed = false;
      console.log(`[${tag}] ${relative(process.cwd(), path)} · ${Math.round(performance.now() - start)} ms · pid ${process.pid}`);
    } catch (error) {
      failed = true;
      if (!stopped) report(error);
    } finally {
      if (!stopped) {
        const needed = new Set([...compiling].map(file => dirname(file)));
        for (const dir of needed) {
          try { observe(dir); }
          catch (error) { report(error); }
        }
        if (!failed) for (const [dir, watcher] of folders) {
          if (!needed.has(dir)) { watcher.close(); folders.delete(dir); }
        }
      }
      compiling = undefined;
      if (pending) { pending = false; void update(); }
    }
  }

  observe(dirname(path));
  void update();
  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const watcher of folders.values()) watcher.close();
    folders.clear();
  };
}
