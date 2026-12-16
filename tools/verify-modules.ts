import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { bindings, buildModules } from "./modules";
import { checkWindow } from "./window-check";

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/foreign-modules-"));
const file = (name: string) => resolve(dir, name);
try {
  // The app consumes two separate, explicitly named source directories.
  const modules = ["packages/core/tests/fixtures/native", "apps/scope/native"].map(src => relative(dir, resolve(src)));
  await writeFile(file("foreign-views.json"), JSON.stringify({ modules }));
  const output = file("foreign-views.generated.ts");
  await writeFile(output, "// hand written");
  await assert.rejects(bindings(dir, false), /handwritten/);
  await rm(output);
  await assert.rejects(bindings(dir, true), /Stale/);
  await bindings(dir, false);
  assert(await buildModules(dir, "debug"));
  const options = 'export const windowOptions = { title: "Module probe", width: 340, height: 200, requires: requiredViews };';
  const entry = file("App.tsx");
  for (const renderer of ["react","solid"]) {
    const isReact = renderer === "react";
    await writeFile(entry, [
      isReact ? 'import { useState } from "react";' : 'import { createSignal } from "solid-js";',
      'import { nativeComponent, Text } from "@foreign-views/' + renderer + '";',
      'import { ProbeBadge, requiredViews } from "./foreign-views.generated";',
      options, 'const Badge = nativeComponent(ProbeBadge);',
      'export default function Demo() {',
      '  const [value, setValue] = ' + (isReact ? "useState" : "createSignal") + '(0);',
      '  return <Badge seed={42} onReady={setValue}><Text>{' + (isReact ? "value" : "value()") + '}</Text></Badge>;',
      '}',
    ].join("\n"));
    const cmd = [process.execPath, "tools/dev.ts", ...(isReact ? [] : ["--solid"]), entry];
    await checkWindow(cmd, {}, async ({ commits, until }) => {
      assert.equal(commits[0].nodes, 2);
      await until(() => commits.length > 1, "SwiftUI onAppear event");
      assert.equal(commits[1].nodes, 2);
      assert.equal(commits[1].commands, 1);
      assert(commits[1].bytes < 50);
      console.log(renderer, "· two linked modules · SwiftUI onAppear updated its child ·", commits[1].bytes, "bytes");
    });
  }
  // The stock host does not include this module. Preflight should fail before
  // opening a window or accepting any command.
  await writeFile(file("Missing.ts"), [
    'import { runApp, NSTextField } from "@foreign-views/appkit";',
    'import { requiredViews } from "./foreign-views.generated";',
    options, 'runApp(windowOptions, () => new NSTextField({ text: "Wrong host" }));',
  ].join("\n"));
  const missing = Bun.spawnSync([process.execPath, file("Missing.ts")], {
    timeout: 6000, env: { ...process.env, FOREIGN_VIEWS_DEVELOPMENT_LIBRARY: undefined },
  });
  assert.notEqual(missing.exitCode, 0);
  assert.match(missing.stderr.toString(), /Missing or incompatible native component test.probe-badge@1/);
  console.log("Stock host refused the extension before opening the window.");
} finally {
  await rm(dir, { recursive: true, force: true });
}
