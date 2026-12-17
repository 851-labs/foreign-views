import { test, expect } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { nativePackage, nativeSources } from "../../packages/core/src/native-paths";
import { createProject, starterVersion } from "../create-app";
import { bindings } from "../cli/modules";
import type { Adapter } from "../starters/starter";

const checkout = join(import.meta.dir, "../..");
const { catalog } = await Bun.file(join(checkout, "package.json")).json();

test("unknown dependencies fail generation instead of leaving a missing version", () => {
  expect(() => starterVersion("unknown-starter-package")).toThrow("SDK catalog for unknown-starter-package");
});

async function verifyStarterPackages(dir: string, adapter: Adapter) {
  const app = await Bun.file(join(dir, "package.json")).json();
  expect(app.catalog).toBeUndefined();
  expect(JSON.stringify(app)).not.toContain("catalog:");
  const packages: Record<string, string> = {};
  for (const path of app.workspaces) {
    const vendored = await Bun.file(join(dir, path, "package.json")).json();
    const workspace = basename(path);
    const original = await Bun.file(join(checkout, "packages", workspace, "package.json")).json();
    if (["appkit", "swiftui", "metal"].includes(workspace)) {
      // Only the chosen JSX binding and its helpers may leave the checkout.
      for (const renderer of ["react", "solid"]) {
        if (renderer !== adapter) delete original.exports["./" + renderer];
        const sources = new Bun.Glob(renderer + "{.,-}*").scanSync({ cwd: join(dir, path, "src") });
        const expected = [renderer + ".ts"];
        if (workspace === "swiftui") expected.push(renderer === "react" ? "react-list.tsx" : "solid-list.ts");
        expect([...sources].sort()).toEqual(renderer === adapter ? expected.sort() : []);
      }
      for (const field of ["peerDependencies", "peerDependenciesMeta"]) {
        for (const name of Object.keys(original[field])) {
          if (!Object.hasOwn(app.dependencies, name)) delete original[field][name];
        }
        if (!Object.keys(original[field]).length) delete original[field];
      }
    }
    if (original.name === "@foreign-views/react") {
      expect(app.dependencies.react).toBe(catalog.react);
      expect(vendored.peerDependencies.react).toBe(original.peerDependencies.react);
    }
    for (const group of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      for (const name of Object.keys(original[group] ?? {})) {
        if (original[group][name] === "catalog:") original[group][name] = catalog[name];
      }
    }
    expect(vendored).toEqual(original);
    expect(JSON.stringify(vendored)).not.toContain("catalog:");
    packages[vendored.name] = "workspace:*";
  }
  const tools = ["typescript", "@types/bun"];
  if (adapter === "react") {
    packages.react = catalog.react;
    tools.push("@babel/core", "@types/react", "react-refresh");
  } else if (adapter === "solid") {
    packages["solid-js"] = catalog["solid-js"];
    tools.push("@babel/core", "babel-preset-solid", "solid-refresh", "@babel/plugin-transform-typescript");
  }
  expect(app.dependencies).toEqual(packages);
  expect(app.devDependencies).toEqual(Object.fromEntries(tools.map(name => [name, catalog[name]])));
  return app;
}

async function verifyVendoredSdk(dir: string, adapter: Adapter) {
  const vendor = "vendor/foreign-views";
  const sdk = join(dir, vendor);
  const project = await verifyStarterPackages(dir, adapter);
  const entry = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
  if (adapter !== "appkit") {
    const source = await Bun.file(join(dir, entry)).text();
    expect(source).toContain('from "@foreign-views/swiftui/' + adapter + '"');
    expect(source).toContain('from "@foreign-views/' + adapter + '"');
    expect(source.startsWith("/** @jsxImportSource @foreign-views/solid */")).toBe(adapter === "solid");
  }
  const cli = "bun vendor/foreign-views/tools/cli/";
  expect(project.scripts).toEqual({
    dev: cli + "dev.ts " + entry,
    modules: cli + "modules.ts ./",
    swiftui: cli + "swiftui.ts",
    appkit: cli + "appkit.ts",
    embed: cli + "embed.ts",
    check: "tsc --noEmit && bun test ./tests",
    build: cli + "build.ts --project . --dist" + (adapter === "solid" ? " --solid" : ""),
  });

  expect(await readdir(join(sdk, "tools"))).toEqual(["cli"]);
  const sourceCli = join(checkout, "tools/cli"), copiedCli = join(sdk, "tools/cli");
  const sources = new Bun.Glob("**/*.{ts,js,css,html,swift}");
  const expected = [...sources.scanSync({ cwd: sourceCli })].filter(file => adapter === "react" || file !== "refresh.ts");
  const copied = [...new Bun.Glob("**/*").scanSync({ cwd: copiedCli, dot: true })];
  expect(copied.sort()).toEqual(expected.sort());
  for (const file of copied) {
    expect(file).not.toMatch(/(^|\/)(\.|check|verify|tests|node_modules|cache|coverage|dist)|\.test\./);
    expect(await Bun.file(join(copiedCli, file)).text()).toBe(await Bun.file(join(sourceCli, file)).text());
  }
  expect(await Bun.file(join(sdk, "build.ts")).exists()).toBe(false);
  const swift = join(sdk, nativePackage);
  expect((await readdir(swift)).sort()).toEqual(["Package.swift", "src"]);
  expect(await readdir(sdk)).not.toContain("native");
  expect(await Bun.file(join(sdk, "packages/core/src/native-paths.ts")).exists()).toBe(true);
  const source = await Bun.file(join(swift, "Package.swift")).text();
  expect(source).not.toContain(".testTarget");
  for (const target of ["ForeignViewsNative", "ForeignViewsModules", "ForeignViewsEmbedded"]) {
    expect(source).toContain('.library(name: "' + target + '"');
    expect(source).toContain('.target(name: "' + target + '"');
  }
  const original = join(import.meta.dir, "../..", nativeSources);
  for await (const file of new Bun.Glob("**/*.swift").scan({ cwd: original })) {
    const copied = await Bun.file(join(sdk, nativeSources, file)).text();
    expect(copied).toBe(await Bun.file(join(original, file)).text());
  }
  expect(project.workspaces).not.toContain(vendor + "/" + nativePackage);
  expect(project.dependencies["@foreign-views/native"]).toBeUndefined();
  expect(project.devDependencies["@foreign-views/native"]).toBeUndefined();
  const readme = await Bun.file(join(dir, "README.md")).text();
  for (const toolkit of ["appkit", "swiftui", "metal"]) {
    const binding = adapter === "appkit" ? "" : "/" + adapter;
    expect(readme).toContain("`@foreign-views/" + toolkit + binding + "`");
  }
  expect(readme).toContain(vendor + "/" + nativePackage);
  expect(readme).toContain("src/native/module.json");
  expect(readme).toContain(entry);
  for (const file of [entry, "src/main.ts", "tests/App.test.ts"]) {
    expect(await Bun.file(join(dir, file)).exists()).toBe(true);
  }
  const rootFiles = await readdir(dir);
  expect(rootFiles.filter(file => /\.tsx?$/.test(file))).toEqual([]);
  expect(rootFiles).not.toContain("native");
}

test("projects include a local SDK, one renderer, and no other projects or caches", async () => {
  const base = await mkdtemp(join(tmpdir(), "fv-starter "));
  try {
    for (const adapter of ["appkit", "react", "solid"] as const) {
      const dir = await createProject(join(base, adapter + "-example"), adapter);
      const manifest = await Bun.file(join(dir, "package.json")).json();
      const sdk = join(dir, "vendor/foreign-views");
      const workspaces = ["appkit", "core", "swiftui", "metal", ...(adapter === "appkit" ? [] : [adapter])].sort();
      expect((await readdir(join(sdk, "packages"))).sort()).toEqual([...workspaces, "native"].sort());
      expect(manifest.workspaces.sort()).toEqual(workspaces.map(key => "vendor/foreign-views/packages/" + key));
      await verifyVendoredSdk(dir, adapter);
      const config = await Bun.file(join(dir, "tsconfig.json")).json();
      for (const declaration of config.files) {
        expect(await Bun.file(join(dir, declaration)).exists()).toBe(true);
      }
      for (const workspace of workspaces) {
        const root = join(sdk, "packages", workspace);
        expect((await readdir(root)).sort()).toEqual(["package.json", "src"]);
        const pkg = await Bun.file(join(root, "package.json")).json();
        for (const entry of Object.values<string>(pkg.exports)) {
          expect(await Bun.file(join(root, entry)).exists()).toBe(true);
        }
      }
      expect(await Bun.file(join(sdk, "LICENSE")).text()).toContain("MIT License");
      expect(await Bun.file(join(dir,"foreign-views.json")).exists()).toBe(false);
      expect(manifest.dependencies["@foreign-views/" + adapter]).toBe("workspace:*");
      expect(manifest.dependencies.react !== undefined).toBe(adapter === "react");
      expect(manifest.dependencies["solid-js"] !== undefined).toBe(adapter === "solid");
      for await (const file of new Bun.Glob("**/*").scan({ cwd: sdk, dot: true })) {
        expect(file).not.toMatch(/(^|\/)(node_modules|tests|apps|\.build|\.git)\//i);
      }
    }
  } finally { await rm(base, { recursive: true }); }
});

test("the optional SwiftUI starter carries complete bindings and no handwritten Swift", async () => {
  const base = await mkdtemp(join(tmpdir(), "fv-reading-"));
  try {
    for (const adapter of ["appkit","react","solid"] as const) {
      const dir = await createProject(join(base,"Read-" + adapter),adapter,{swiftui:true});
      await verifyVendoredSdk(dir, adapter);
      const [module] = await bindings(dir,true);
      expect(module.definition.sources).toEqual([]);
      expect(module.definition.views.map(v=>v.initializer?.type)).toEqual(["Stepper","Gauge","Toggle"]);
      expect(await readdir(join(dir,"src/native"))).toEqual(["module.json"]);
      const entry = await Bun.file(join(dir,"src",adapter === "appkit" ? "App.ts" : "App.tsx")).text();
      expect(entry).toContain('title: "Read-' + adapter + '"');
      expect(entry).toContain("requires: requiredViews");
      expect(entry).toContain("Show pages left");
      expect(await Bun.file(join(dir,"README.md")).text()).not.toContain("Add one");
    }
  } finally { await rm(base, {recursive:true,force:true}); }
});

test("an existing directory or symlink is never a new project", async () => {
  const base = await mkdtemp(join(tmpdir(), "fv-existing-"));
  try {
    const dir = join(base, "Example"), link = join(base, "Shortcut");
    await mkdir(dir);
    await Bun.write(join(dir, "App.ts"), "user code");
    await symlink(dir, link);
    for (const path of [dir, link])
      await expect(createProject(path, "react")).rejects.toThrow("already exists");
    expect(await readdir(dir)).toEqual(["App.ts"]);
    expect(await Bun.file(join(dir, "App.ts")).text()).toBe("user code");
    await expect(createProject(join(base, "invalid name"), "appkit")).rejects.toThrow("name");
  } finally { await rm(base, { recursive: true }); }
});
