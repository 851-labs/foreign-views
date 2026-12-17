import { existsSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { targets } from "./targets";

// Both checkout and detached commands resolve the SDK from this file.
export const sdkRoot = resolve(import.meta.dir, "../..");

export function hasDemos() {
  return existsSync(join(sdkRoot, "apps"));
}

export function usageError(message: string): never {
  console.error(message);
  process.exit(1);
}

export function requireDemo(name: string, command: "start" | "build" | "dev") {
  if (!Object.hasOwn(targets, name))
    usageError("Unknown demo " + JSON.stringify(name) + ". Run bun run " + command + " --list to see available demos.");
}

// Prefer src/main.ts. Keep existing flat projects working even when they
// have an unrelated src/ directory. Swift hosts may have no main.ts at all.
export function sourceDirectory(project: string) {
  const src = join(project, "src");
  if (existsSync(join(src, "main.ts"))) return src;
  if (existsSync(join(project, "main.ts"))) return project;
  return statSync(src, { throwIfNoEntry: false })?.isDirectory() ? src : project;
}

// A direct dev entry can be a file in src/ or a standalone example.
export function projectDirectory(entry: string) {
  const dir = dirname(entry);
  if (basename(dir) !== "src" || existsSync(join(dir, "foreign-views.json"))) return dir;
  const parent = dirname(dir);
  return sourceDirectory(parent) === dir ? parent : dir;
}
