import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { nativePackage, nativeSources } from "../../packages/core/src/native-paths";
import { sourceDirectory } from "../project";
import { targets } from "../targets";

const root = resolve(import.meta.dir, "../..");
function projects(area: string) {
  return readdirSync(join(root, area), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules")
    .map(entry => join(area, entry.name));
}

// Traverse source-bearing directories such as native/ or panels/ too. A
// leftover flat entry must fail even when the preferred src/ entry exists.
function misplaced(project: string, dir = project): string[] {
  const errors: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const { name } = entry;
    if (name.startsWith(".") || (dir === project && name === "src")) continue;
    const path = join(dir, name);
    if (entry.isDirectory()) {
      if (!/^(?:node_modules|target|dist|tests?|fixtures?|__tests__|__fixtures__)$/i.test(name))
        errors.push(...misplaced(project, path));
    } else if (name !== "Package.swift" && name !== "build.rs" && !/\.(?:config|test|spec)\.[cm]?[jt]sx?$/.test(name)
      && /\.(?:[cm]?[jt]sx?|swift|rs|metal|html|css)$/.test(name)) errors.push(path);
  }
  return errors;
}

function sourceFile(project: string, entry: string) {
  const file = resolve(root, project, entry);
  expect(file.startsWith(resolve(root, project, "src") + sep), relative(root, file)).toBe(true);
  expect(statSync(file).isFile()).toBe(true);
}

test("all checked-in demos keep their entry, native modules and implementation under src/", () => {
  const apps = projects("apps");
  for (const id of Object.keys(targets)) expect(apps).toContain("apps/" + id);
  for (const app of apps) {
    expect(misplaced(app)).toEqual([]);
    const dir = join(root, app);
    expect(sourceDirectory(dir)).toBe(join(dir, "src"));
    if (existsSync(join(dir, "Package.swift"))) {
      expect([...new Bun.Glob("src/**/*.swift").scanSync({ cwd: dir })].length).toBeGreaterThan(0);
    } else {
      sourceFile(app, existsSync(join(dir, "Cargo.toml")) ? "src/main.rs" : "src/main.ts");
    }
    const config = join(dir, "foreign-views.json");
    if (existsSync(config)) {
      const { modules } = JSON.parse(readFileSync(config, "utf8"));
      for (const path of modules ?? []) sourceFile(app, join(path, "module.json"));
    }
  }
});

function checkExports(project: string, entry: unknown) {
  if (typeof entry === "string" && /\.[cm]?[jt]sx?$/.test(entry)) sourceFile(project, entry);
  if (entry && typeof entry === "object") {
    for (const value of Object.values(entry)) checkExports(project, value);
  }
}

test("SDK packages keep production sources and exported entry points under src/", () => {
  expect(nativeSources).toBe(nativePackage + "/src");
  for (const project of projects("packages")) {
    expect(misplaced(project)).toEqual([]);
    const dir = join(root, project);
    expect(statSync(join(dir, "src")).isDirectory()).toBe(true);
    const files = [...new Bun.Glob("src/**/*").scanSync({ cwd: dir })];
    expect(files.some(file => /\.(?:[cm]?[jt]sx?|swift|rs)$/.test(file)), project).toBe(true);
    const manifest = join(dir, "package.json");
    if (existsSync(manifest)) checkExports(project, JSON.parse(readFileSync(manifest, "utf8")).exports);
  }
});
