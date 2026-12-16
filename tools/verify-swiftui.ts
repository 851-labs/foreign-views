// Exercise the local SDK and a real Swift compiler without relying on a
// particular Xcode's symbol count. No graph output leaves the temporary tree.
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseModule } from "@foreign-views/core/generator";
import { combine, scan, verify } from "./swiftui/compiler";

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
console.log("SwiftUI " + index.sdk + " verified " + index.calls + " calls across " + index.supported +
  "/" + index.types + " view structs. Checked combined output, alternate forms and compiler rejection.");
