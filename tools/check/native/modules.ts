import { $ } from "bun";
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { bindings, buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";
import { testWindowEnv, visibleTests } from "../verification";

const { values } = parseArgs({ args: process.argv.slice(2), options: {
  "binding-rounds": { type: "string", default: "1" },
} });
const rounds = Number(values["binding-rounds"]);
assert(Number.isSafeInteger(rounds) && rounds >= 1, "Expected a positive integer for --binding-rounds");

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/foreign-modules-"));
const file = (name: string) => resolve(dir, name);
try {
  // The app links a view target, a service-only target and Scope's native module.
  const modules = ["packages/core/tests/fixtures/native", "packages/core/tests/fixtures/services", "apps/scope/src/native"].map(src => relative(dir, resolve(src)));
  await writeFile(file("foreign-views.json"), JSON.stringify({ modules }));
  const output = file("foreign-views.generated.ts");
  await writeFile(output, "// hand written");
  await assert.rejects(bindings(dir, false), /handwritten/);
  await rm(output);
  await assert.rejects(bindings(dir, true), /Stale/);
  await bindings(dir, false);
  assert(await buildModules(dir, "debug"));
  const options = 'export const windowOptions = { title: "Module probe", width: 340, height: 200, requires: requiredViews };';
  for (const renderer of ["appkit","react","solid"]) {
    const entry = file(renderer === "appkit" ? "App.ts" : renderer === "solid" ? "SolidApp.tsx" : "App.tsx");
    const isReact = renderer === "react";
    await writeFile(entry, (renderer === "solid" ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + (renderer === "appkit" ? [
      'import { Text } from "@foreign-views/swiftui";',
      'import { ProbeBadgeView, requiredViews } from "./foreign-views.generated";',
      options, 'export default function Demo() {',
      '  const detail = new Text(0);',
      '  return new ProbeBadgeView({ seed: 42, onReady: n => detail.setText(n) }, { detail, heading: new Text("Label") });',
      '}',
    ] : [
      isReact ? 'import { useState } from "react";' : 'import { createSignal } from "solid-js";',
      'import { nativeComponent } from "@foreign-views/' + renderer + '";',
      'import { Text } from "@foreign-views/swiftui/' + renderer + '";',
      'import { ProbeBadge, requiredViews } from "./foreign-views.generated";',
      options, 'const Badge = nativeComponent(ProbeBadge);',
      'export default function Demo() {',
      '  const [value, setValue] = ' + (isReact ? "useState" : "createSignal") + '(0);',
      '  return <Badge seed={42} onReady={setValue} slots={{',
      '    detail: <Text>{' + (isReact ? "value" : "value()") + '}</Text>, heading: <Text>Label</Text>,',
      '  }} />;',
      '}',
    ]).join("\n"));
    const cmd = [process.execPath, "tools/cli/dev.ts", ...(renderer === "solid" ? ["--solid"] : []), entry];
    await checkWindow(cmd, {}, async ({ commits, until }) => {
      assert.equal(commits[0].nodes, 5);
      await until(() => commits.length > 1, "SwiftUI onAppear event");
      assert.equal(commits[1].nodes, 5);
      assert.equal(commits[1].commands, 1);
      assert(commits[1].bytes < 50);
      console.log(renderer, "· three linked modules · SwiftUI onAppear updated its detail slot ·", commits[1].bytes, "bytes");
    });
  }
  // A native control emits readiness and invokes a menu shortcut in the
  // same application. The worker issues the same command
  // twice, resets, then increments again. Check every intermediate event.
  const sequence = [
    'import type { NativeHandle } from "@foreign-views/core";',
    'import { ProbeMeter, requiredViews, type ProbeMeterReport, type ProbeMeterScale } from "./foreign-views.generated";',
    'const scales: ProbeMeterScale[] = [{gain:1,ticks:[]}, {gain:1.25,label:"dB ↗",ticks:[0,5,10]}];',
    options,
    'const levels: number[] = [];',
    'let ready = false;',
    'const menu = (run: () => void) => [{ title: "View", items: [{',
    '  title: "Go", id: "go", shortcut: "g", onPress() { if (ready) run(); },',
    '}]}];',
    'function drive(meter: Pick<NativeHandle<typeof ProbeMeter>, "command">) {',
    '  meter.command("increment", 3);',
    '  meter.command("increment", 3);',
    '  meter.command("reset");',
    '  meter.command("increment", 7);',
    '  meter.command("measure", {index:1, tags:["🪩", "left"]});',
    '}',
    'function receive(reports: readonly ProbeMeterReport[], done: () => void) {',
    '  const [r] = reports;',
    '  if (levels.join() === "3,6,0,7" && reports.length === 1 && r.reading === 8.75 && r.scale.label === "dB ↗" &&',
    '    r.scale.ticks.join() === "0,5,10" && r.request.index === 1 && r.request.tags?.join() === "🪩,left") done();',
    '}',
  ];
  for (const renderer of ["appkit","react","solid"]) {
    const entry = file(renderer === "appkit" ? "Commands.ts" : renderer === "solid" ? "SolidCommands.tsx" : "Commands.tsx");
    const isReact = renderer === "react";
    await writeFile(entry, [renderer === "solid" ? "/** @jsxImportSource @foreign-views/solid */" : "", ...sequence, ...(renderer === "appkit" ? [
      'import { column } from "@foreign-views/appkit";',
      'import { Text } from "@foreign-views/swiftui";',
      'import { ProbeMeterView } from "./foreign-views.generated";',
      'export default function Demo() {',
      '  const value = new Text("Waiting");',
      '  const meter = new ProbeMeterView({ limit: 10, scales, onReady() { ready = true; },',
      '    onLevel(n) { levels.push(n); }, onReport(n) { receive(n, () => value.setText("Done")); },',
      '  });',
      '  return column([meter, value], { padding: 42, menuBar: menu(() => drive(meter)) });',
      '}',
    ] : [
      isReact ? 'import { useState, useRef } from "react";' : 'import { createSignal } from "solid-js";',
      'import { nativeComponent } from "@foreign-views/' + renderer + '";',
      'import { Text, VStack } from "@foreign-views/swiftui/' + renderer + '";',
      'const Meter = nativeComponent(ProbeMeter);',
      'export default function Demo() {',
      isReact ? '  const meter = useRef<NativeHandle<typeof ProbeMeter>>(null);'
        : '  let meter!: NativeHandle<typeof ProbeMeter>;',
      '  const [value, set] = ' + (isReact ? "useState" : "createSignal") + '("Waiting");',
      '  return <VStack menuBar={menu(() => drive(' + (isReact ? "meter.current!" : "meter") + '))}>',
      '    <Meter limit={10} scales={scales} ref={meter} onReady={() => { ready = true; }}',
      '    onLevel={n => { levels.push(n); }} onReport={n => receive(n, () => set("Done"))} />',
      '    <Text>{' + (isReact ? "value" : "value()") + '}</Text></VStack>;',
      '}',
    ])].join("\n"));
    await checkWindow([process.execPath, "tools/cli/dev.ts", ...(renderer === "solid" ? ["--solid"] : []), entry],
      {}, async ({ commits, until }) => {
        await until(() => commits.length >= 3, "ordered native commands in " + renderer);
        assert.equal(commits[1].commands, 5);
        assert.equal(commits[1].properties, 0);
        assert.equal(commits[2].commands, 1);
        assert.equal(commits[2].properties, 1);
        console.log(renderer, "· NSViewController", visibleTests() ? "appeared" : "attached", "with parent · ⌘G → NSLevelIndicator reported 3, 6, 0, 7 · nested records returned 8.75 dB ·", commits[1].bytes, "bytes");
      });
  }
  const controls = [
    'import type { NativeEdit } from "@foreign-views/core";',
    'import { ProbeAdjust, requiredViews } from "./foreign-views.generated";',
    options,
    'const log: string[] = [];',
    'let first: NativeEdit, toggle: NativeEdit, last: NativeEdit;',
    'let immediate = false;',
    'function handlers(level: (n: number) => void, enable: (b: boolean) => void, done: () => void) {',
    '  return {',
    '    onLevel(n: number, edit: NativeEdit) {',
    '      log.push(n + "@" + edit.revision);',
    '      if (edit.revision === 1) first = edit; else last = edit;',
    '      level(Math.min(n, 3));',
    '    },',
    '    onToggle(b: boolean, edit: NativeEdit) { toggle = edit; log.push(b + "@" + edit.revision); enable(b); },',
    '    onImmediate() { immediate = true; },',
    '    onCorrected() {',
    '      if (immediate && log.join() === "2@1,true@1,4@2" && !first.isCurrent() && toggle.isCurrent() && last.isCurrent()) done();',
    '    },',
    '  };',
    '}',
  ];
  for (const renderer of ["appkit","react","solid"]) {
    const entry = file(renderer === "appkit" ? "Edits.ts" : renderer === "solid" ? "SolidEdits.tsx" : "Edits.tsx");
    const isReact = renderer === "react";
    await writeFile(entry, [renderer === "solid" ? "/** @jsxImportSource @foreign-views/solid */" : "", ...controls,
      ...(renderer === "appkit" ? [
        'import { column } from "@foreign-views/appkit";',
        'import { Text } from "@foreign-views/swiftui";',
        'import { ProbeAdjustView } from "./foreign-views.generated";',
        'export default function Demo() {',
        '  const root = column([]);',
        '  const panel = new ProbeAdjustView({ level: 0, enabled: false,',
        '    ...handlers(level => panel.set({level}), enabled => panel.set({enabled}), () => root.setChildren([panel, new Text("Done")])) });',
        '  root.setChildren([panel]); return root;',
        '}',
      ] : [
        isReact ? 'import { useState as state } from "react";' : 'import { createSignal as state } from "solid-js";',
        'import { nativeComponent } from "@foreign-views/' + renderer + '";',
        'import { Text, VStack } from "@foreign-views/swiftui/' + renderer + '";',
        'const Adjust = nativeComponent(ProbeAdjust);',
        'export default function Demo() {',
        '  const [level, setLevel] = state(0), [enabled, setEnabled] = state(false), [done, finish] = state(false);',
        '  return <VStack><Adjust level={' + (isReact ? "level" : "level()") + '} enabled={' + (isReact ? "enabled" : "enabled()") + '}',
        '    {...handlers(setLevel, setEnabled, () => finish(true))} />',
        '    {' + (isReact ? "done" : "done()") + ' && <Text>Done</Text>}</VStack>;',
        '}',
      ])].join("\n"));
    const command = [process.execPath, "tools/cli/dev.ts", ...(renderer === "solid" ? ["--solid"] : []), entry];
    for (let round = 1; round <= rounds; round++) {
      await checkWindow(command, {}, async ({ commits, until }) => {
        assert.equal(commits[0].nodes, 2);
        await until(() => commits.some(c => c.nodes === 3), `two-way SwiftUI bindings in ${renderer} (round ${round})`);
      });
    }
    console.log(renderer, "· Stepper & Toggle · 3 immediate writes · worker corrected 4 to 3 · windows", rounds);
  }
  // No hidden view is required to call a service. The success label only
  // appears once valid results, cancellation and typed errors agree.
  for (const renderer of ["appkit","react","solid"]) {
    const entry = file(renderer === "appkit" ? "Service.ts" : renderer === "solid" ? "SolidService.tsx" : "Service.tsx");
    const isReact = renderer === "react";
    await writeFile(entry, [
      renderer === "solid" ? "/** @jsxImportSource @foreign-views/solid */" : "",
      'import { BookIndex, requiredNative, type BookIndexHit } from "./foreign-views.generated";',
      'import { NativeServiceError } from "@foreign-views/core";',
      options.replace("requiredViews", "requiredNative"),
      'async function probe() {',
      '  const controller = new AbortController();',
      '  const old = BookIndex.search({ text:"cancel" }, { signal:controller.signal });',
      '  controller.abort();',
      '  const aborted = await old.then(() => false, e => e.name === "AbortError");',
      '  const timeout = await BookIndex.search({ text:"cancel" }, { timeoutMs:10 })',
      '    .then(() => false, e => e instanceof NativeServiceError && e.code === "timeout");',
      '  const [matches, count] = await Promise.all([BookIndex.search({ text:"harbor", start:1 }), BookIndex.count()]);',
      '  const result: BookIndexHit = matches[0];',
      '  const failed = await BookIndex.fail("Bad 🧭").then(() => false, e =>',
      '    e instanceof NativeServiceError && e.code === "badQuery" && e.message === "Bad 🧭");',
      '  const reset = await BookIndex.reset();',
      '  if (aborted && timeout && failed && count === 3 && reset === undefined && matches.length === 1 &&',
      '      result.title === "River harbor" && result.page === 3) return result.title;',
      '  throw Error("Service check failed");',
      '}',
      ...(renderer === "appkit" ? [
        'import { Text } from "@foreign-views/swiftui";',
        'export default function Search() {',
        '  const status = new Text("Loading");',
        '  void probe().then(result => status.setText(result));',
        '  return status;',
        '}',
      ] : [
        isReact ? 'import { useEffect, useState } from "react";' : 'import { createSignal, onMount } from "solid-js";',
        'import { Text } from "@foreign-views/swiftui/' + renderer + '";',
        'export default function Search() {',
        '  const [title, set] = ' + (isReact ? "useState" : "createSignal") + '("Loading");',
        isReact ? '  useEffect(() => { void probe().then(set); }, []);' : '  onMount(() => { void probe().then(set); });',
        '  return <Text>{' + (isReact ? 'title' : 'title()') + '}</Text>;',
        '}',
      ]),
    ].join("\n"));
    await checkWindow([process.execPath, "tools/cli/dev.ts", ...(renderer === "solid" ? ["--solid"] : []), entry],
      {}, async ({ commits, until }) => {
        await until(() => commits.length >= 2, "service results for " + renderer);
        assert.equal(commits[0].nodes, 1);
        assert.equal(commits[1].nodes, 1);
        assert.equal(commits[1].properties, 1);
        console.log(renderer, "· async search, concurrent count, failure, abort, timeout and reset · one visible node");
      });
  }
  // The stock host does not include this module. Preflight should fail before
  // opening a window or accepting any command.
  await writeFile(file("Missing.ts"), [
    'import { runApp, NSTextField } from "@foreign-views/appkit";',
    'import { requiredViews } from "./foreign-views.generated";',
    options, 'runApp(windowOptions, () => new NSTextField({ text: "Wrong host" }));',
  ].join("\n"));
  const config = file("tsconfig.json");
  await writeFile(config, JSON.stringify({
    extends: "../../tsconfig.json", include: ["*.ts", "*.tsx"],
  }));
  await $`bun --no-install tsc --project ${config}`;
  const missing = Bun.spawnSync([process.execPath, file("Missing.ts")], {
    timeout: 6000, env: testWindowEnv({ FOREIGN_VIEWS_DEVELOPMENT_LIBRARY: undefined }),
  });
  assert.notEqual(missing.exitCode, 0);
  assert.match(missing.stderr.toString(), /Missing or incompatible native component test.probe-badge@2/);
  console.log("Stock host refused the extension before opening the window.");
} finally {
  await rm(dir, { recursive: true, force: true });
}
