import { strict as assert } from "node:assert";
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { nativePackage } from "../packages/core/src/native-paths";
import { request } from "@foreign-views/core/inspect/client";
import { createProject } from "./create-app";
import { checkWindow } from "./window-check";
import { verifySamples } from "./verify-appkit-samples";
import { scan } from "./appkit/compiler";
import { declaration } from "./appkit/properties";
import pickers from "../packages/core/tests/fixtures/pickers/module.json";

const index = await scan();
const slider = index.controls.find(c => c.name === "NSSlider")!;
assert(slider.fields.some(f => f.name === "doubleValue" && f.owner === "NSControl"));
assert(slider.fields.some(f => f.name === "minValue" && f.owner === "NSSlider"));
assert.match(slider.skipped.knobThickness,/No public setter/);
assert.match(slider.skipped.isEnabled,/reserved/);
for (const [name,bind] of [["NSDatePicker","dateValue"],["NSColorWell","color"]]) {
  const entry = index.controls.find(c=>c.name===name)!;
  assert.deepEqual(declaration(entry,{bind}).views[0], pickers.views.find(v=>v.control?.type===name));
}
console.log("AppKit",index.sdk,"·",index.setters,"checked setters across",index.supported,"of",index.types,"control classes");

const app = `import { batch, column, NSButton } from "@foreign-views/appkit";
import { writeFileSync } from "node:fs";
import * as api from "./foreign-views.generated";
export const windowOptions = {title:"Gain", width:360, height:330, requires:api.requiredViews};

export default function App() {
  function change(value:number, state:boolean) {
    batch(() => {
      slider.set({doubleValue:value});
      power.set({state});
      output.set({stringValue:value + (state ? " on" : " off")});
      button.set({title:"Gain " + value});
    });
  }
  const slider = new api.SystemNSSliderView({
    minValue:0, maxValue:100, isContinuous:true, doubleValue:25,
    onChange: v => change(Math.min(v,80),power.props.state), layout:{accessible:"Gain",width:230},
  });
  const power = new api.SystemNSSwitchView({state:false,onChange: v => change(slider.props.doubleValue,v)});
  const clear = new api.SystemNSButtonView({title:"Clear",onPress: () => change(0,false)});
  const output = new api.SystemNSTextFieldView({isEditable:false,stringValue:"25 off",layout:{width:150}});
  const button = new NSButton({title:"Gain 25",onPress:() => change(75,false)});
  const controls = [slider,power,clear,output,button];
  const result = process.env.FV_MIXER_RESULT;
  const checks = new api.MixerChecksView({layout:{height:1},onResult: status => {
    if (result) writeFileSync(result,status);
  }});
  return column(result ? [...controls,checks] : controls, {align:"center",spacing:12,padding:24});
}
`;
const test = `import { test, expect } from "bun:test";
import { mount } from "@foreign-views/appkit/testing";
import App from "../src/App";
test("the generated control accepts typed edits", () => {
  const root = mount(App());
  try {
    const gain = root.nodes("native").find(n=>n.sent.nativeType === "system.nsslider@1")!;
    root.send(gain,"native",JSON.stringify({name:"onChange",value:60}),1);
    expect(JSON.parse(gain.sent.nativeConfig as string)).toMatchObject({doubleValue:60});
    expect(root.nodes().some(n => n.input.title === "Gain 60")).toBe(true);
    expect(root.errors).toEqual([]);
  } finally { root.unmount(); }
});
`;
const scratch = await mkdtemp(join(tmpdir(),"fv control exports "));
try {
  const original = await createProject(join(scratch,"Before"),"appkit");
  const project = join(scratch,"Gain");
  await rename(original,project);
  await $`bun install --offline --ignore-scripts`.cwd(project).quiet();
  const run = (...args: string[]) => $`bun run appkit ${args}`.cwd(project).quiet().nothrow();
  for (const args of [["NSSlider","--bind","knobThickness"],["NSSlider","--props","isEnabled"],
    ["NSSwitch","--bind","state","--press"],["NSWindow","--props","title"]]) {
    const result = await run(...args,"--emit");
    assert.notEqual(result.exitCode,0);
    assert.equal(result.stdout.length,0,"invalid selection produced output");
  }
  for (const args of [["--json","--html"],["--props","title","--html"]]) {
    const result = await run(...args);
    assert.notEqual(result.exitCode,0);
    assert.equal(result.stdout.length,0);
  }
  const page = await run("--html");
  assert.equal(page.exitCode,0,page.stderr.toString());
  const html = join(scratch,"AppKit controls.html");
  await writeFile(html,page.stdout);
  const presets = await verifySamples(html,index.controls);
  const level = await run("NSSlider","--props","minValue,maxValue,isContinuous","--bind","doubleValue","--emit");
  assert.equal(level.exitCode,0,level.stderr.toString());
  assert.deepEqual(level.json().views[0].bindings,{doubleValue:"onChange"});
  assert.deepEqual(presets.NSSlider.manifest, level.json());
  const combined = presets.NSSlider.manifest;
  for (const args of [["NSSwitch","--bind","state"],["NSButton","--props","title","--press"],
    ["NSTextField","--props","isEditable,stringValue"]]) {
    const result = await run(...args,"--emit");
    assert.equal(result.exitCode,0,result.stderr.toString());
    assert.equal(result.json().views[0].control.type,args[0]);
    assert.deepEqual(presets[args[0]].manifest, result.json());
    combined.views.push(presets[args[0]].manifest.views[0]);
  }
  await mkdir(join(project,"src/native"));
  await writeFile(join(project,"src/native/module.json"),JSON.stringify(combined));
  await cp("packages/core/tests/fixtures/control-checks",join(project,"tests/checks"),{recursive:true});
  await writeFile(join(project,"foreign-views.json"),'{"modules":["./src/native","./tests/checks"]}');
  await writeFile(join(project,"src/App.ts"),app);
  await writeFile(join(project,"tests/App.test.ts"),test);
  await $`bun run modules`.cwd(project);
  await $`bun run check`.cwd(project);
  await $`swift build --package-path vendor/foreign-views/${nativePackage}`.cwd(project).quiet();
  await checkWindow([process.execPath,"vendor/foreign-views/tools/dev.ts","src/App.ts","--inspect"],{
    cwd:project, startupTimeout:90_000,
    env:{FOREIGN_VIEWS_INSPECT_ACTIONS:"1",FOREIGN_VIEWS_INSPECT_LABELS:"1"},
  }, async ({pid,commits,until})=>{
    const tree = (await request(pid,{cmd:"tree"})).nodes;
    const button = tree.find(n => n.label === "Gain 25")!;
    const before = commits.length;
    await request(pid,{cmd:"press",id:button.id});
    await until(()=>commits.length>before,"update generated control");
    assert((await request(pid,{cmd:"tree"})).nodes.some(n=>n.label==="Gain 75"));
    assert.equal((await request(pid,{cmd:"info"})).errors,0);
  });
  await $`bun run build`.cwd(project);
  const bundle = join(scratch,"Gain.app");
  await $`ditto --norsrc --noextattr ${join(project,"dist/Gain.app")} ${bundle}`;
  await $`codesign --verify --deep --strict ${bundle}`;
  await rm(project,{recursive:true});
  const report = join(scratch,"result");
  await checkWindow([join(bundle,"Contents/MacOS/Gain")],{cwd:scratch,env:{FV_MIXER_RESULT:report}},async ({commits,until})=>{
    await until(()=>existsSync(report),"target-action on standalone controls");
    assert.equal(await Bun.file(report).text(),"verified");
    assert(commits[0].nodes>=6 && commits.length>=3);
  });
  console.log("AppKit export verified in a detached project and with 68 slider edits, switch and reset in the relocated binary");
} finally { await rm(scratch,{recursive:true,force:true}); }
