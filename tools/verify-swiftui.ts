// Exercise the local SDK and a real Swift compiler without relying on a
// particular Xcode's symbol count. No graph output leaves the temporary tree.
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createElement } from "react";
import { mount as ts } from "@foreign-views/appkit/testing";
import { mount as react } from "@foreign-views/react/testing";
import { mount as solid } from "@foreign-views/solid/testing";
import { snapshot } from "@foreign-views/core/testing";
import { compileSolid } from "@foreign-views/solid/compiler";
import { $ } from "bun";
import { generateTypeScript, parseModule } from "@foreign-views/core/generator";
import { combine, scan, verify } from "./swiftui/compiler";
import { examples } from "./swiftui/examples";
import { manifest } from "./swiftui/signatures";
import pickers from "../packages/core/tests/fixtures/pickers/module.json";

async function cli(args: string[], fail = false) {
  const child = Bun.spawn([process.execPath, join(import.meta.dir,"swiftui.ts"), ...args], { stdout:"pipe", stderr:"pipe" });
  const [code,out,err] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
  assert.equal(code, fail ? 1 : 0, err);
  if (fail) {
    assert.equal(out, "", "failed commands must not emit partial JSON");
    return err;
  }
  return out;
}

const index = await scan();
const entries = new Map(index.views.map(v => [v.name, v]));
const ids = new Set(index.views.flatMap(v => v.forms.map(f => f.id)));
assert.equal(ids.size, index.calls);
assert.equal(entries.size, index.types);
assert.ok(index.supported > 0 && index.supported <= index.types);
for (const name of ["Toggle","Gauge","Text","Button","Stepper","VStack","TextEditor","DisclosureGroup"])
  assert.ok(entries.get(name)?.forms.length, "Expected a checked " + name + " call");
const controls = ["Stepper","Gauge","Toggle"];
const expected = combine(controls.map(n => entries.get(n)!.forms[0]));
assert.deepEqual(parseModule(JSON.parse(await cli([...controls, "--emit"]))), parseModule(expected));
const selected = JSON.parse(await cli(["DatePicker","ColorPicker","--emit"]));
assert.deepEqual(parseModule(selected).views,
  parseModule(pickers).views.filter(view => view.kind === "swiftui"));
const toggle = entries.get("Toggle")!.forms.find(f => f.call === "Toggle(isOn:label:)")!;
const alt = await cli(["toggle","--emit","--form",toggle.id]);
assert.deepEqual(parseModule(JSON.parse(alt)), parseModule(combine([toggle])));
const wrapper = index.views.find(v => !v.forms.length)!;
assert.match(await cli(["Text",wrapper.name,"--emit"], true), /needs a Swift adapter/);
assert.match(await cli(["DefinitelyNotARealStructure","--emit"], true), /No public/);
assert.match(await cli(["Toggle","--form","not-an-id"], true), /bun run swiftui/);

const scratch = await mkdtemp(join(tmpdir(),"foreign-views-verify-"));
try {
  const sdk = (await new Response(Bun.spawn(["xcrun","--sdk","macosx","--show-sdk-path"]).stdout).text()).trim();
  const entry = entries.get("Toggle")!;
  const mixed = {...entry, forms:entry.forms.slice(), skipped:{...entry.skipped}};
  const invalid = structuredClone(toggle);
  invalid.id = "000000000000";
  invalid.declaration.initializer.arguments[0].label = "invalidArgumentLabel";
  mixed.forms.unshift(invalid);
  await verify([mixed],scratch,sdk,true);
  assert.deepEqual(mixed.forms, entries.get("Toggle")!.forms);
  const empty = {...mixed, forms:[invalid]};
  await verify([empty],scratch,sdk,true);
  assert.equal(empty.forms.length, 0);
} finally {
  await rm(scratch, {recursive:true,force:true});
}

// Typecheck all three examples against each individual emitted module.
await mkdir(".build", {recursive:true});
const docs = await mkdtemp(".build/swiftui-samples-");
try {
  for (const form of index.views.flatMap(view => view.forms)) {
    const dir = join(docs,form.id);
    const samples = examples(form);
    await mkdir(dir);
    await Bun.write(join(dir,"foreign-views.generated.ts"), generateTypeScript([parseModule(manifest(form))]));
    await Bun.write(join(dir,"App.ts"), samples.ts);
    await Bun.write(join(dir,"React.tsx"), samples.react);
    await Bun.write(join(dir,"Solid.tsx"), samples.solid);
    const { app } = await compileSolid<{ default: import("@foreign-views/solid").View }>(resolve(dir,"Solid.tsx"));
    const js = await import(resolve(dir,"App.ts"));
    const jsx = await import(resolve(dir,"React.tsx"));
    const roots = [ts(js.default()), react(createElement(jsx.default)), solid(app.default)];
    function compare() {
      for (const root of roots.slice(1)) {
        assert.deepEqual(snapshot(root.tree.root),snapshot(roots[0].tree.root),form.call);
        assert.deepEqual(root.packets.map(p=>p.length),roots[0].packets.map(p=>p.length),form.call);
      }
    }
    try {
      compare();
      for (const root of roots) {
        const node = root.nodes("native").find(n => n.sent.nativeType === form.declaration.name);
        assert.ok(node, form.call);
        for (const [key,name] of Object.entries(form.declaration.bindings ?? {})) {
          const value = { boolean:false, number:0.75, integer:6, string:"Edited" }[form.declaration.props[key]];
          root.send(node,"native",JSON.stringify({name,value}),1);
          assert.equal(JSON.parse(node.sent.nativeConfig as string)[key],value,form.call);
        }
        assert.deepEqual(root.errors,[]);
      }
      compare();
    } finally { for (const root of roots) root.unmount(); }
  }
  const config = join(docs,"tsconfig.json");
  await Bun.write(config,JSON.stringify({
    extends:"../../tsconfig.json", include:["**/*.ts","**/*.tsx","../../packages/core/toolchain.d.ts","../../packages/react/external.d.ts"],
  }));
  await $`bun --no-install tsc --project ${config}`;
  const catalog = join(docs,"catalog.html");
  await Bun.write(catalog,await cli(["--html"]));
  await $`swift tools/VerifyCatalog.swift ${catalog}`;
} finally { await rm(docs, {recursive:true,force:true}); }
console.log(index.calls * 3, "TypeScript, React and Solid examples verified against individual modules");
console.log("SwiftUI " + index.sdk + " verified " + index.calls + " calls across " + index.supported +
  "/" + index.types + " view structs. Checked combined output, alternate forms and compiler rejection.");
