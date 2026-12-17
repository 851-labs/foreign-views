import { watch, type FSWatcher } from "node:fs";

// A new source might resolve a missing import. Avoid retry loops from
// generated outputs and dependency installs while a build is failing.
export function isRetrySource(name: string) {
  return /\.(?:[jt]sx?|html|metal|json|txt)$/.test(name)
    && !name.split("/").some(part => [".git", ".build", "node_modules"].includes(part));
}

// One watcher per source directory. A failed watcher can be replaced on the
// next compile, and delayed events from the old handle must not evict it.
export class DirectoryWatches {
  private readonly folders = new Map<string, FSWatcher>();

  constructor(
    private readonly save: (dir: string, name: string) => void,
    private readonly report: (error: unknown) => void,
  ) {}

  observe(dir: string) {
    const current = this.folders.get(dir);
    if (current) return current;
    const watcher = watch(dir, { recursive: true }, (_, name) => {
      if (name && this.folders.get(dir) === watcher) this.save(dir, name);
    });
    watcher.on("error", error => {
      if (this.folders.get(dir) !== watcher) return;
      this.folders.delete(dir);
      watcher.close();
      this.report(error);
    });
    this.folders.set(dir, watcher);
    return watcher;
  }

  retain(needed: ReadonlySet<string>) {
    for (const [dir, watcher] of this.folders) {
      if (needed.has(dir)) continue;
      this.folders.delete(dir);
      watcher.close();
    }
  }
}
