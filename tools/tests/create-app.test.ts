import { test, expect } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { nativePackage, nativeSources } from "../../packages/core/src/native-paths";
import { createProject, starterVersion } from "../create-app";
import { bindings } from "../modules";
import type { Adapter } from "../starter";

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
    const original = await Bun.file(join(checkout, "packages", basename(path), "package.json")).json();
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
  expect(project.scripts.build).toStartWith("bun " + vendor + "/tools/build.ts --project . --dist");
  expect(await Bun.file(join(sdk, "tools/build.ts")).exists()).toBe(true);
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
  expect(readme).toContain(vendor + "/" + nativePackage);
  expect(readme).toContain("src/native/module.json");
  const entry = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
  expect(project.scripts.dev).toEndWith("/tools/dev.ts " + entry);
  expect(readme).toContain(entry);
  for (const file of [entry, "src/main.ts", "tests/App.test.ts"]) {
    expect(await Bun.file(join(dir, file)).exists()).toBe(true);
  }
  const rootFiles = await readdir(dir);
  expect(rootFiles.filter(file => /\.tsx?$/.test(file))).toEqual([]);
  expect(rootFiles).not.toContain("native");
  expect(await Bun.file(join(sdk, "tools/project.ts")).exists()).toBe(true);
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
      expect(manifest.scripts.dev).toStartWith("swift build --package-path vendor/foreign-views/" + nativePackage + " && ");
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
      expect(await Bun.file(join(sdk, "tools/swiftui/compiler.ts")).exists()).toBe(true);
      for (const piece of ["release.ts", "native-features.ts", "panel-host.ts", "sdk/catalog.html","sdk/catalog.ts","sdk/catalog.js","swiftui/catalog.html",
        "swiftui/catalog.js","appkit/catalog.js","appkit/catalog.html","appkit/catalog.css","appkit/selection.ts"])
        expect(await Bun.file(join(sdk, "tools", piece)).exists()).toBe(true);
      expect(manifest.scripts.swiftui).toContain("tools/swiftui.ts");
      expect(manifest.scripts.appkit).toContain("tools/appkit.ts");
      expect(await Bun.file(join(sdk, "tools/appkit/properties.ts")).exists()).toBe(true);
      expect(await Bun.file(join(sdk, "tools/sdk/compiler.ts")).exists()).toBe(true);
      expect(await Bun.file(join(dir,"foreign-views.json")).exists()).toBe(false);
      expect(manifest.dependencies["@foreign-views/" + adapter]).toBe("workspace:*");
      expect(manifest.scripts.build.includes("--solid")).toBe(adapter === "solid");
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
      const project = await Bun.file(join(dir,"package.json")).json();
      expect(project.scripts.dev).not.toContain("swift build");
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
