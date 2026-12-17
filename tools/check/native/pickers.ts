import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { $ } from "bun";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";

const common = `import * as api from "./foreign-views.generated";
export const windowOptions = {
  title:"Pickers", host:"swiftui" as const, width:520, height:400, requires:api.requiredViews,
};
const start = Date.UTC(2026, 5, 21, 16, 30);
const ink = 0x186d67ff;
`;

const plain = common + `
import { batch } from "@foreign-views/appkit";
import { Button, VStack } from "@foreign-views/swiftui";
export default function App() {
  const result = new Button({label:"Waiting",disabled:true,onPress() {}});
  const checks = new api.CheckPickersView({date:start, color:ink, layout:{height:1},onResult:label=>result.set({label})});
  function date(value:number) { batch(()=>{
    when.set({dateValue:value});
    picker.set({selection:value});
    checks.set({date:value});
  }); }
  function color(value:number) { batch(()=>{
    well.set({color:value});
    tint.set({selection:value});
    checks.set({color:value});
  }); }
  const when = new api.SystemNSDatePickerView({dateValue:start, onChange:date,layout:{width:250,height:32}});
  const well = new api.SystemNSColorWellView({color:ink,onChange:color,layout:{width:64,height:32}});
  const picker = new api.SystemDatePickerView({selection:start,title:"Reading time",onChange:date});
  const tint = new api.SystemColorPickerView({selection:ink,title:"Bookmark color",onChange:color});
  return new api.ActionSceneView({},[new VStack([when,well,picker,tint,result,checks],{spacing:18,insetX:40})]);
}
`;
function jsx(solid:boolean) {
  const adapter = solid ? "solid" : "react";
  const date = solid ? "date()" : "date", color = solid ? "color()" : "color", label = solid ? "label()" : "label";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + common + `
import { nativeComponent } from "@foreign-views/${adapter}";
import { Button, VStack } from "@foreign-views/swiftui/${adapter}";
import { ${solid ? "createSignal" : "useState"} as state } from "${solid ? "solid-js" : "react"}";
const When = nativeComponent(api.SystemNSDatePicker);
const Well = nativeComponent(api.SystemNSColorWell);
const Picker = nativeComponent(api.SystemDatePicker);
const Tint = nativeComponent(api.SystemColorPicker);
const Scene = nativeComponent(api.ActionScene);
const Checks = nativeComponent(api.CheckPickers);
export default function App() {
  const [date,setDate] = state(start);
  const [color,setColor] = state(ink);
  const [label, setLabel] = state("Waiting");
  return <Scene><VStack spacing={18} insetX={40}>
    <When dateValue={${date}} onChange={value=>setDate(value)} layout={{width:250,height:32}} />
    <Well color={${color}} onChange={value=>setColor(value)} layout={{width:64,height:32}} />
    <Picker title="Reading time" selection={${date}} onChange={value=>setDate(value)} />
    <Tint title="Bookmark color" selection={${color}} onChange={value=>setColor(value)} />
    <Button disabled label={${label}} onPress={()=>{}} />
    <Checks date={${date}} color={${color}} layout={{height:1}} onResult={value=>setLabel(value)}/>
  </VStack></Scene>;
}
`;
}

await mkdir(".build",{recursive:true});
const dir = await mkdtemp(resolve(".build/pickers-"));
const file = (name:string)=>join(dir,name);
try {
  const modules = ["pickers","picker-checks","actions"].map(n=>"../../packages/core/tests/fixtures/" + n);
  await writeFile(file("foreign-views.json"),JSON.stringify({modules}));
  await bindings(dir,false);
  await buildModules(dir,"debug");
  const apps = {"App.ts":plain,"React.tsx":jsx(false),"Solid.tsx":jsx(true)};
  for (const [name,src] of Object.entries(apps)) await writeFile(file(name),src);
  const config = file("tsconfig.json");
  await writeFile(config,JSON.stringify({
    extends:"../../tsconfig.json",include:["*.ts","*.tsx"],
  }));
  await $`bun --no-install tsc --project ${config}`;
  for (const name of Object.keys(apps)) {
    await checkWindow([process.execPath,"tools/cli/dev.ts",file(name),"--inspect"],{
      env:{FOREIGN_VIEWS_INSPECT_LABELS:"1"},
    },async ({pid,commits}) => {
      let label: string | undefined;
      for (let turn=0; turn<270; turn++) {
        label = (await request(pid,{cmd:"tree", kind:"button"})).nodes[0]?.label;
        if (label && label !== "Waiting") break;
        await Bun.sleep(35);
      }
      assert.equal(label,"verified",name + " failed at " + label);
      assert.equal((await request(pid,{cmd:"info"})).errors,0);
      assert(commits.length >= 4 && commits.every(c=>c.nodes===commits[0].nodes));
      console.log(name, "· AppKit and SwiftUI date and color controls verified");
    });
  }
} finally { await rm(dir,{recursive:true,force:true}); }
