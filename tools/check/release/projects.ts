// Use a directory outside the checkout. A missing import must not be silently
// satisfied by the root workspace or a native library from another project.
import { strict as assert } from "node:assert";
import { mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { request } from "@foreign-views/core/inspect/client";
import { sdkRoot } from "../../cli/project";
import { createProject } from "../../create-app";
import { vendor } from "../../starters/scripts";
import { checkWindow } from "../window-check";

const dir = await mkdtemp(join(tmpdir(), "foreign views projects "));
const swiftui = process.argv.includes("--swiftui");
delete process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY;
try {
  for (const adapter of ["appkit", "react", "solid"] as const) {
    const name = (swiftui ? "Reading-" : "Starter-") + adapter;
    const src = await createProject(join(dir, "original", name), adapter, {swiftui});
    const project = join(dir, name);
    await rename(src, project);
    // Reuse the checkout's installed Bun dependencies in the local cache.
    await $`bun install --offline --ignore-scripts`.cwd(project).quiet();
    const lock = await Bun.file(join(project, "bun.lock")).text();
    assert(!lock.includes("@foreign-views/native"), "The vendored Swift package must stay outside Bun's dependency graph");
    if (adapter === "appkit") {
      assert.doesNotMatch(lock, /"(?:react|solid-js|react-reconciler|@babel\/core)"/);
    }
    if (swiftui) {
      const module = await Bun.file(join(project, "src/native/module.json")).json();
      const emitted = await $`bun run swiftui Stepper Gauge Toggle --emit`.cwd(project).quiet();
      // The starter adds control-specific styles to the discovered calls.
      for (const view of module.views) {
        assert(view.initializer.modifiers.length > 0);
        delete view.initializer.modifiers;
      }
      assert.deepEqual(emitted.json(),module,"Starter initializers must match discovery");
      const generated = join(project,"src/foreign-views.generated.ts");
      const original = await Bun.file(generated).text();
      await rm(generated);
      await $`bun run modules`.cwd(project);
      assert.equal(await Bun.file(generated).text(),original);
    }
    await $`bun run check`.cwd(project);
    if (!swiftui) {
      const panel = ({appkit:"AppKit.ts",react:"React.tsx",solid:"Solid.tsx"})[adapter];
      for (const file of ["shared.ts",panel])
        await Bun.write(join(project,"src",file), Bun.file(join(sdkRoot, "packages/core/tests/fixtures/embedded", file)));
      await $`bun run embed ${"src/" + panel} Panel.js`.cwd(project);
      assert((await Bun.file(join(project,"Panel.js")).text()).includes("__foreignPanel"));
    }
    const entry = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
    const file = join(project, entry);
    const original = await Bun.file(file).text();
    const env = { NODE_ENV: "development", FOREIGN_VIEWS_INSPECT_ACTIONS: "1", FOREIGN_VIEWS_INSPECT_LABELS: "1" };
    // Start the vendored dev CLI directly so the inspector targets its PID.
    await checkWindow([process.execPath, join(vendor, "tools/cli/dev.ts"), entry, "--inspect"],
      { cwd: project, env, startupTimeout:90_000 }, async ({ pid, commits, until }) => {
        async function press(label: string) {
          const { nodes } = await request(pid, { cmd: "tree" });
          const target = nodes.find(node => node.label === label);
          assert(target, "Missing " + label);
          const before = commits.length;
          await request(pid, { cmd: "press", id: target.id });
          await until(() => commits.length > before, "press after reload");
        }
        const info = await request(pid, { cmd: "info" });
        assert.equal(info.title, name);
        assert.equal(info.renderer, adapter === "appkit" ? "typescript" : adapter);
        await press(swiftui ? "Read to page 58" : "Add one");
        const n = commits.length;
        await Bun.write(file, swiftui ? original.replace("Read to page ", "Continue to page ") : original.replace("Add one", "Next"));
        await until(() => commits.length > n, "edit in detached project");
        await press(swiftui ? "Continue to page 68" : "Next");
        if (swiftui) {
          await press("Start over");
          await press("Continue to page 10");
        }
        assert.equal((await request(pid, { cmd: "info" })).errors, 0);
      });
    await Bun.write(file, original);
    await $`bun run build`.cwd(project);
    await $`bun run build --jsc`.cwd(project);
    const apps = [join(dir, name + ".app"), join(dir, "jsc", name + ".app")];
    const dist = join(project, "dist");
    const lightweight = join(dist,"jsc",name + ".app", "Contents/Resources/Main.js");
    const script = await Bun.file(lightweight).text();
    // A bad runtime dependency must never replace the previous JSC build.
    if (adapter === "appkit" && !swiftui) {
      await Bun.write(file, 'import "node:fs";\n' + original);
      const failed = await $`bun run build --jsc`.cwd(project).quiet().nothrow();
      assert.notEqual(failed.exitCode, 0);
      assert.match(failed.text()+failed.stderr.toString(), /JavaScriptCore/);
      assert.equal(await Bun.file(lightweight).text(), script);
    }
    for (const [i, app] of apps.entries()) {
      await $`ditto --norsrc --noextattr ${join(dist,i ? "jsc" : "", name + ".app")} ${app}`;
      await $`codesign --verify --strict --deep ${app}`;
      const host = i ? join(app, "Contents/MacOS", name) : join(app, "Contents/Frameworks/libForeignViewsNative.dylib");
      const products = (await $`otool -L ${host}`.quiet()).text();
      assert.doesNotMatch(products, /\/(?:WebKit|MetalKit)\.framework\//, "Starter kept unused native frameworks");
    }
    await rm(project, { recursive: true });
    const mounts: number[][] = [];
    for (const app of apps) {
      await checkWindow([join(app, "Contents/MacOS", name)], { cwd: dir }, async ({ commits }) => {
        const { nodes, bytes, properties } = commits[0];
        assert(nodes >= (swiftui ? 16 : 3));
        mounts.push([nodes, bytes, properties]);
      });
    }
    assert.deepEqual(mounts[1], mounts[0], "Bun and JavaScriptCore produced different mount sizes");
    console.log(name, "· types, button, live edit, signed Bun and JSC launches after source removal");
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
