import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { $ } from "bun";
import { createElement } from "react";
import { mount as ts } from "@foreign-views/appkit/testing";
import { snapshot } from "@foreign-views/core/testing";
import { generateTypeScript, parseModule } from "@foreign-views/core/generator";
import { mount as react } from "@foreign-views/react/testing";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount as solid } from "@foreign-views/solid/testing";
import { declaration, type Control } from "./appkit/properties";

interface Sample {
  manifest: ReturnType<typeof declaration>;
  command: string;
  ts: string;
  react: string;
  solid: string;
}

async function exercise(dir: string, sample: Sample) {
  const view = sample.manifest.views[0];
  const local = await import(resolve(dir, "App.ts"));
  const jsx = await import(resolve(dir, "React.tsx"));
  const { app } = await compileSolid<{ Control: (initial: object) => import("@foreign-views/solid").View }>(resolve(dir,"Solid.tsx"));
  let presses = 0;
  const initial = {
    ...Object.fromEntries(Object.entries(view.props).map(([k,t]) => [k, t === "boolean" ? true :
      t === "string" ? "Example" : k === "minValue" ? 0 : k === "maxValue" ? 100 : 1])),
    ...(view.control.action && {onPress: () => presses++}),
  };
  const roots = [ts(local.makeControl(initial)), react(createElement(jsx.Control,initial)), solid(() => app.Control(initial))];
  function compare() {
    for (const r of roots.slice(1)) assert.deepEqual(snapshot(r.tree.root),snapshot(roots[0].tree.root),view.type);
  }
  try {
    compare();
    for (const root of roots) {
      const node = root.nodes("native").find(n => n.sent.nativeType === view.name)!;
      assert(node,view.type);
      for (const [key,name] of Object.entries(view.bindings ?? {})) {
        const value = view.props[key] === "boolean" ? false : 7;
        root.send(node,"native",JSON.stringify({name,value}),1);
        assert.equal(JSON.parse(node.sent.nativeConfig as string)[key],value,view.type);
      }
      if (view.control.action) root.send(node, "native", JSON.stringify({name:view.control.action}));
      assert.deepEqual(root.errors,[]);
    }
    assert.equal(presses, view.control.action ? 3 : 0);
    compare();
  } finally { for (const r of roots) r.unmount(); }
}

// Work from what WebKit actually put on the clipboard targets. A test that
// called snippet() directly would miss a stale tab or an outdated selection.
export async function verifySamples(html: string, controls: Control[]) {
  await mkdir(".build",{recursive:true});
  const base = await mkdtemp(".build/appkit-samples-");
  try {
    const report = join(base,"report.json");
    await $`swift tools/VerifyCatalog.swift ${html} --report ${report}`;
    const {cases,presets}: {cases:Sample[],presets:Record<string,Sample>} = await Bun.file(report).json();
    let n = 0;
    for (const control of controls) for (const {name} of control.fields) {
      const {manifest,command} = cases[n++];
      assert.deepEqual(manifest, declaration(control,{props:[name]}));
      assert.equal(command,"bun run appkit " + control.name + " --props " + name + " --emit");
    }
    assert.equal(n,cases.length);
    const all = [...cases,...Object.values(presets)];
    for (const [i,sample] of all.entries()) {
      const dir = join(base,String(i));
      await mkdir(dir);
      await Bun.write(join(dir,"foreign-views.generated.ts"),generateTypeScript([parseModule(sample.manifest)]));
      await Bun.write(join(dir,"App.ts"),sample.ts);
      await Bun.write(join(dir,"React.tsx"),sample.react);
      await Bun.write(join(dir,"Solid.tsx"),sample.solid);
      if (i >= cases.length) await exercise(dir,sample);
    }
    const config = join(base,"tsconfig.json");
    await Bun.write(config,JSON.stringify({
      extends:"../../tsconfig.json", include:["**/*.ts","**/*.tsx","../../packages/core/toolchain.d.ts","../../packages/react/external.d.ts"],
    }));
    await $`bun --no-install tsc --project ${config}`;
    console.log(all.length * 3,"AppKit snippets checked,",Object.keys(presets).length,"presets mounted in all three adapters");
    return presets;
  } finally { await rm(base,{recursive:true,force:true}); }
}
