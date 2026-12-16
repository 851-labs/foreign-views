import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { $ } from "bun";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "./modules";
import { checkWindow } from "./window-check";
import fixture from "../packages/core/tests/fixtures/controls/module.json";

const common = `import * as api from "./foreign-views.generated";
import { nativeCapabilities, supportsNativeView } from "@foreign-views/core";
export const windowOptions = {
  title:"AppKit controls", width:360, height:300,
  requires:api.requiredViews.filter(view => view !== api.FutureStepper),
};
const settings = { minValue:0, maxValue:100, isContinuous:true, layout:{width:200} };
function check() {
  if (supportsNativeView(api.FutureStepper,nativeCapabilities())) throw Error("Future stepper should be absent");
}
function summary(value: number, active: boolean) { return value + (active ? " on" : " off"); }
`;
const plain = common + `
import { column, NSButton, batch } from "@foreign-views/appkit";
export default function App() {
  check();
  const output = new api.ReadoutView({isEditable:false, stringValue:"25 off", layout:{width:160}});
  const gain = new api.GainView({...settings, level:25, onChange: value => change(Math.min(value,80),power.props.state)});
  const power = new api.ActiveView({state:false,onChange: value => change(gain.props.level,value)});
  const clear = new api.ClearView({title:"Clear",onPress: () => change(0,false)});
  const result = new NSButton({title:"Waiting",onPress() {}});
  const checks = new api.MixerChecksView({layout:{height:1},onResult: title => result.set({title})});
  function change(level:number,state:boolean) {
    batch(() => {
      gain.set({level});
      power.set({state});
      output.set({stringValue:summary(level,state)});
    });
  }
  return column([gain,power,clear,output,result,checks],{align:"center",spacing:10,padding:24});
}
`;

function jsx(solid: boolean) {
  const gain = solid ? "gain()" : "gain", power = solid ? "power()" : "power", label = solid ? "label()" : "label";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + common + `
import { Button, VStack, nativeComponent } from "@foreign-views/${solid ? "solid" : "react"}";
import { ${solid ? "createSignal" : "useState"} as state } from "${solid ? "solid-js" : "react"}";
const Gain = nativeComponent(api.Gain);
const Active = nativeComponent(api.Active);
const Clear = nativeComponent(api.Clear);
const Readout = nativeComponent(api.Readout);
const Checks = nativeComponent(api.MixerChecks);
export default function App() {
  check();
  const [gain,setGain] = state(25);
  const [power,setPower] = state(false);
  const [label,setLabel] = state("Waiting");
  return <VStack spacing={10}>
    <Gain {...settings} level={${gain}} onChange={value => setGain(Math.min(value,80))} />
    <Active state={${power}} onChange={value => setPower(value)} />
    <Clear title="Clear" onPress={() => { setGain(0); setPower(false); }}/>
    <Readout isEditable={false} stringValue={summary(${gain},${power})} layout={{width:160}}/>
    <Button label={${label}} onPress={() => {}} />
    <Checks layout={{height:1}} onResult={setLabel}/>
  </VStack>;
}
`;
}

await mkdir(".build",{recursive:true});
const dir = await mkdtemp(resolve(".build/mixer-"));
const file = (name:string) => join(dir,name);
try {
  const fixtures = "../../packages/core/tests/fixtures/";
  await writeFile(file("foreign-views.json"),JSON.stringify({modules:[fixtures+"controls",fixtures+"control-checks"]}));
  await bindings(dir,false);
  await buildModules(dir,"debug");

  const bad = structuredClone(fixture);
  bad.views[0].control.properties[3] = { property:"invalidValueMember", value:"level" };
  await writeFile(file("Invalid.swift"),generateSwift(parseModule(bad)));
  const result = await $`xcrun --sdk macosx swiftc -typecheck -swift-version 6 -I native/.build/debug -I native/.build/debug/Modules ${file("Invalid.swift")}`.quiet().nothrow();
  assert.notEqual(result.exitCode,0);
  assert.match(result.stderr.toString(),/invalidValueMember/);

  const apps = {"App.ts":plain,"React.tsx":jsx(false),"Solid.tsx":jsx(true)};
  for (const [name,source] of Object.entries(apps)) await writeFile(file(name),source);
  const project = file("tsconfig.json");
  await writeFile(project, JSON.stringify({
    extends:"../../tsconfig.json",include:["*.ts","*.tsx","../../packages/core/toolchain.d.ts","../../packages/react/external.d.ts"],
  }));
  await $`bun --no-install tsc --project ${project}`;
  for (const name of Object.keys(apps)) {
    await checkWindow([process.execPath,"tools/dev.ts",file(name),"--inspect"], {
      env:{FOREIGN_VIEWS_INSPECT_LABELS:"1"},
    }, async ({pid,commits}) => {
      let status: string | undefined;
      for (let n=0; n<210; n++) {
        const {nodes} = await request(pid,{cmd:"tree"});
        status = nodes.find(node=>node.label)?.label;
        if (status && status !== "Waiting") break;
        await Bun.sleep(35);
      }
      assert.equal(status,"verified",name + " failed at " + status);
      assert.equal((await request(pid,{cmd:"info"})).errors,0);
      assert(commits.length >= 4 && commits.every(c=>c.nodes===commits[0].nodes));
      console.log(name, "· 68 slider actions · corrected value · switch · clear · stable identity · verified");
    });
  }
} finally {
  await rm(dir,{recursive:true,force:true});
}
