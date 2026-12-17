import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { DirectoryWatches, isRetrySource } from "./watch-coordinator";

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
  let files = new Sources([path]);
  let compiling: Sources | undefined;
  const saves = new Set<string>([path]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false, stopped = false, failed = false;
  const active = () => !stopped;

  const folders = new DirectoryWatches((dir, name) => {
    const file = resolve(dir, name);
    if (!files.has(file) && !compiling?.has(file)) {
      if (!failed || !isRetrySource(name)) return;
    }
    saves.add(file);
    clearTimeout(timer);
    timer = setTimeout(update, 75);
  }, report);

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
          try { folders.observe(dir); }
          catch (error) { report(error); }
        }
        if (!failed) folders.retain(needed);
      }
      compiling = undefined;
      if (pending) { pending = false; void update(); }
    }
  }

  folders.observe(dirname(path));
  void update();
  return () => {
    stopped = true;
    clearTimeout(timer);
    folders.retain(new Set());
  };
}
