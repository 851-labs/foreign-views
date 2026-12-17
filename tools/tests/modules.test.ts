import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindings, loadModules, packageSource } from "../cli/modules";
import { stageBundle } from "../cli/release/bundle";
import { projectDirectory, sourceDirectory, usesSolid } from "../cli/project";

test("dev and release select the Solid compiler from a JSX pragma or a runtime import", () => {
  for (const kit of ["appkit", "swiftui", "metal", "future-kit"]) {
    expect(usesSolid(`import * as UI from "@foreign-views/${kit}/solid";`)).toBeTrue();
    expect(usesSolid(`import * as UI from "@foreign-views/${kit}/react";`)).toBeFalse();
  }
  expect(usesSolid('/** @jsxImportSource @foreign-views/solid */\nimport App from "./App";')).toBeTrue();
  expect(usesSolid('/** @jsxImportSource solid-js */\nconst n = <Widget />;')).toBeTrue();
  expect(usesSolid('// License\n/**\n * @jsxImportSource @foreign-views/solid\n */\nconst n = <Widget />;')).toBeTrue();
  expect(usesSolid('import { Text } from "@foreign-views/swiftui/react";\nconst code = `\n/** @jsxImportSource @foreign-views/solid */\n`;')).toBeFalse();
  expect(usesSolid('import { runApp } from "@foreign-views/solid"; const n = <number>1;', "ts")).toBeTrue();
  expect(usesSolid('import { embed } from "@foreign-views/solid/embedded";')).toBeTrue();
  expect(usesSolid('import { Text } from "@foreign-views/future-kit/internal/solid";')).toBeFalse();
  expect(usesSolid('import { Text } from "@elsewhere/future-kit/solid";')).toBeFalse();
  expect(usesSolid('import type { ListProps } from "@foreign-views/swiftui/solid";')).toBeFalse();
  expect(usesSolid('// import { Text } from "@foreign-views/swiftui/solid";')).toBeFalse();
  expect(usesSolid('const example = "@foreign-views/metal/solid";')).toBeFalse();
  expect(usesSolid('import { Text } from "@foreign-views/swiftui/react"; const n = <Text>solid</Text>;')).toBeFalse();
});

test("development, builds and bindings agree on src/ and existing flat projects", async () => {
  const project = await mkdtemp(join(tmpdir(), "fv layout "));
  try {
    const src = join(project, "src");
    await mkdir(src);
    await Bun.write(join(project, "foreign-views.json"), '{"modules":["./src/native"]}');
    await Bun.write(join(src, "native/module.json"), Bun.file(new URL("../starters/reading-module.json", import.meta.url)));
    const ts = "foreign-views.generated.ts";
    // A Swift host with panels may have no main.ts.
    expect(sourceDirectory(project)).toBe(src);
    await Bun.write(join(project, "main.ts"), "// existing flat entry");
    expect(sourceDirectory(project)).toBe(project);
    expect(projectDirectory(join(project, "App.ts"))).toBe(project);
    await bindings(project, false);
    expect(await Bun.file(join(project, ts)).exists()).toBe(true);
    expect(await Bun.file(join(src, ts)).exists()).toBe(false);
    await Bun.write(join(src, "main.ts"), "// new entry");
    expect(sourceDirectory(project)).toBe(src);
    expect(projectDirectory(join(src, "App.tsx"))).toBe(project);
    await expect(bindings(project, true)).rejects.toThrow(join(src, ts));
    await bindings(project, false);
    expect(await Bun.file(join(src, ts)).text()).toBe(await Bun.file(join(project, ts)).text());
    await Bun.write(join(src, "foreign-views.json"), '{"modules":["./native"]}');
    expect(projectDirectory(join(src, "App.tsx"))).toBe(src);
  } finally { await rm(project, { recursive: true }); }
});

test("a canonical package path has one dependency, scoped to requesting Swift targets", () => {
  const packagePath = '/A/B "C"/Palette';
  const link = { target: "Controls", path: packagePath, product: "Colors" };
  const links = [link, {...link, product:"Labels"}, {...link, target:"Tools"}];
  const names = ["Controls", "Tools", "Other"];
  const manifest = packageSource(names, links);
  expect(manifest).toBe(packageSource(names, [...links].reverse()));
  expect(manifest.match(/\.package\(/g)).toHaveLength(1);
  expect(manifest.match(/\.product\(name: "Colors"/g)).toHaveLength(2);
  expect(manifest).toContain(JSON.stringify(packagePath));
  expect(manifest).toContain('name: "Other", dependencies: ["ForeignViewsModules"]');
  expect(() => packageSource(names, [link, link])).toThrow("Duplicate");
  expect(() => packageSource(names, [link, {...link, path: "/different/palette"}])).toThrow("Ambiguous");
});

test("canonicalize sibling checkouts and report a missing manifest before invoking SwiftPM", async () => {
  const base = await mkdtemp(join(tmpdir(), "fv-links-"));
  try {
    const dir = join(base, "module");
    await mkdir(dir);
    await Bun.write(join(base, "foreign-views.json"), '{"modules":["module"]}');
    await Bun.write(join(dir, "Color.swift"), "// fixture");
    await Bun.write(join(dir, "module.json"), JSON.stringify({
      module: "Controls", sources: ["Color.swift"], packages: [{ path: "../Alias", product: "Palette" }],
      views: [{ name: "test.color@1", type: "Swatch", kind: "swiftui", props: {}, events: {} }],
    }));
    await expect(loadModules(base)).rejects.toThrow("Missing Package.swift");
    const source = join(base, "actual package");
    await mkdir(source);
    await symlink(source, join(base, "Alias"));
    await Bun.write(join(source, "Package.swift"), "// fixture");
    const [module] = await loadModules(base);
    expect(module.links[0].path.endsWith("/actual package")).toBe(true);
    expect(module.links[0].target).toBe("Controls");
  } finally { await rm(base, { recursive: true }); }
});

test("publish only completed bundles and leave unrelated items intact", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fv-package-"));
  const id = "local.foreign-views.project.Stage";
  const app = join(dir, "Stage.app");
  const produce = async (path: string) => {
    await mkdir(join(path,"Contents"), {recursive:true});
    await Bun.write(join(path, "Contents/Info.plist"), "<key>CFBundleIdentifier</key><string>" + id + "</string>");
  };
  try {
    await stageBundle(app, id, produce);
    await Bun.write(join(app, "original"), "keep");
    await expect(stageBundle(app, id, async folder => {
      await produce(folder);
      throw Error("Signing failed");
    })).rejects.toThrow("Signing failed");
    await expect(stageBundle(app, id, async () => {})).rejects.toThrow();
    await expect(stageBundle(app, "different", produce)).rejects.toThrow("Refusing");
    expect(await Bun.file(join(app, "original")).text()).toBe("keep");
    await stageBundle(app, id, produce);
    expect(await readdir(dir)).toEqual(["Stage.app"]);
    expect(await readdir(app)).toEqual(["Contents"]);
  } finally { await rm(dir, {recursive:true}); }
});

test("a Swift-owned project can regenerate both languages and protect handwritten code", async () => {
  const base = await mkdtemp(join(tmpdir(), "fv-embed-"));
  const dir = join(base, "native"), generated = join(dir, "ForeignViews.generated.swift");
  try {
    await mkdir(dir);
    await Bun.write(join(base, "foreign-views.json"), '{"modules":["native"]}');
    await Bun.write(join(dir, "Color.swift"), "// fixture");
    const spec = {
      module: "Controls", sources: ["Color.swift"],
      views: [{name:"test.color@1", type:"Swatch", kind:"swiftui", props:{}, events:{}}],
    };
    const manifest = join(dir, "module.json"), ts = join(base, "foreign-views.generated.ts");
    await Bun.write(manifest, JSON.stringify(spec));
    await bindings(base, false);
    expect(await Bun.file(generated).exists()).toBe(false);
    await expect(bindings(base, true, true)).rejects.toThrow("bun run modules --swift");
    await bindings(base, false, true);
    await bindings(base, true, true);
    const previous = await Bun.file(ts).text();
    expect(previous).toContain("test.color@1");
    expect(await Bun.file(generated).text()).toContain("enum ForeignViewsBindings");
    spec.views[0].name = "test.color@2";
    await Bun.write(generated, "do not overwrite");
    await Bun.write(manifest, JSON.stringify(spec));
    await expect(bindings(base, false, true)).rejects.toThrow("handwritten");
    expect(await Bun.file(ts).text()).toBe(previous);
    expect(await Bun.file(generated).text()).toBe("do not overwrite");
    spec.sources.push("ForeignViews.generated.swift");
    await Bun.write(manifest, JSON.stringify(spec));
    await expect(bindings(base, false, true)).rejects.toThrow("Swift source filenames");
  } finally { await rm(base, { recursive:true, force:true }); }
});

test("a JavaScriptCore app links a Swift executable to the same module contracts", () => {
  const linked = packageSource(["Editor"], [], true);
  expect(linked).toContain('.executableTarget(name: "ForeignViewsWindow"');
  expect(linked).toContain('.target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules","Editor"])');
  expect(linked).not.toContain(".dynamic");
  expect(packageSource([], [], true)).toContain("@executable_path/../Frameworks");
  expect(packageSource(["Editor"])).not.toContain("ForeignViewsEmbedded");
  for (const target of ["ForeignViewsEmbedded", "ForeignViewsWindow", "ForeignViewsNative", "foreignviewsmodules"])
    expect(() => packageSource([target], [], true)).toThrow("collides");
});
