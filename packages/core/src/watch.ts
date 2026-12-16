import { readFileSync, watch, type FSWatcher } from "node:fs";
import { dirname, relative, resolve } from "node:path";

// A single save can produce several delayed notifications, including ones
// triggered by a rename. Remember the contents *used by the compiler*.
// Reading the file for the first time after compilation could miss an edit
// made while a native commit was in progress.
class Sources extends Set<string> {
  hashes = new Map<string, bigint>();
  changed(file: string) {
    const previous = this.hashes.get(file);
    if (previous === undefined) return true;
    try { return Bun.hash(readFileSync(file)) !== previous; }
    catch { return true; } // Let the compiler report a missing import.
  }
}

export async function readSource(files: Set<string> | undefined, file: string) {
  files?.add(file);
  const contents = await Bun.file(file).text();
  if (files instanceof Sources) files.hashes.set(file, Bun.hash(contents));
  return contents;
}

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
  let files = new Sources([path]);
  let compiling: Sources | undefined;
  const saves = new Set<string>([path]);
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
      saves.add(file);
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
    const changed = failed || [...saves].some(file => files.has(file) && files.changed(file));
    saves.clear();
    if (!changed) return;
    const start = performance.now();
    compiling = new Sources([path]);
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
